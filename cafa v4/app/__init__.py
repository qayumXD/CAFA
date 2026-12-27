from __future__ import annotations

import hmac
import os
import secrets
from pathlib import Path

import click
from flask import Flask, jsonify, render_template, request, session
from flask_login import current_user

from .config import Config
from .extensions import db, login_manager
from .models import ModelVersion, User
from .services.model_service import ModelService


def create_app(test_config: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    Path(app.config["DATA_DIR"]).mkdir(parents=True, exist_ok=True)
    db.init_app(app)
    login_manager.init_app(app)

    from .api.admin import admin_bp
    from .api.auth import auth_bp
    from .api.core import core_bp
    from .api.predictions import predictions_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(core_bp)
    app.register_blueprint(predictions_bp)
    app.register_blueprint(admin_bp)

    app.extensions["model_service"] = ModelService(
        Path(app.config["ARTIFACT_DIR"]), Path(app.config["DATA_DIR"])
    )

    @login_manager.user_loader
    def load_user(user_id: str) -> User | None:
        if not user_id.isdigit():
            return None
        return db.session.get(User, int(user_id))

    @login_manager.unauthorized_handler
    def unauthorized():
        return jsonify({"error": "Authentication required."}), 401

    @app.before_request
    def protect_api_requests():
        if not request.path.startswith("/api/"):
            return None
        if request.method not in {"POST", "PUT", "PATCH", "DELETE"}:
            return None
        if not current_user.is_authenticated:
            return None
        expected = session.get("csrf_token", "")
        supplied = request.headers.get("X-CSRF-Token", "")
        if not expected or not hmac.compare_digest(expected, supplied):
            return jsonify({"error": "Security token is missing or invalid. Refresh and try again."}), 403
        return None

    @app.after_request
    def add_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
            "script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
        )
        if request.path.startswith("/api/"):
            response.headers.setdefault("Cache-Control", "no-store")
        return response

    @app.errorhandler(413)
    def upload_too_large(_error):
        return jsonify({"error": "The upload is too large. Maximum size is 10 MB."}), 413

    @app.errorhandler(404)
    def not_found(_error):
        if request.path.startswith("/api/"):
            return jsonify({"error": "Resource not found."}), 404
        return render_template("index.html")

    @app.errorhandler(500)
    def internal_error(_error):
        db.session.rollback()
        if request.path.startswith("/api/"):
            return jsonify({"error": "The server could not complete the request."}), 500
        return render_template("index.html"), 500

    @app.route("/")
    @app.route("/<path:client_path>")
    def index(client_path: str | None = None):
        if client_path and client_path.startswith("api/"):
            return jsonify({"error": "Resource not found."}), 404
        return render_template("index.html")

    @app.cli.command("init-db")
    @click.option("--admin-email", envvar="BOOTSTRAP_ADMIN_EMAIL")
    @click.option("--admin-password", envvar="BOOTSTRAP_ADMIN_PASSWORD")
    @click.option("--admin-name", envvar="BOOTSTRAP_ADMIN_NAME", default="CAFA Administrator")
    def init_db_command(admin_email: str | None, admin_password: str | None, admin_name: str):
        """Create tables and optionally bootstrap the first administrator."""
        db.create_all()
        _seed_model_versions(app)
        if admin_email and admin_password:
            _ensure_admin(admin_email, admin_password, admin_name)
            click.echo(f"Administrator ready: {admin_email.lower()}")
        else:
            click.echo("Database initialized. No administrator was created.")

    @app.cli.command("build-artifact-index")
    @click.option("--min-score", default=0.70, type=click.FloatRange(0.0, 1.0))
    def build_artifact_index_command(min_score: float):
        """Index the supplied full V4 submission and test sequences for fast lookup."""
        service: ModelService = app.extensions["model_service"]
        summary = service.build_full_index(min_score=min_score)
        click.echo(
            f"Indexed {summary['proteins']:,} proteins, {summary['terms']:,} terms, "
            f"and {summary['sequences']:,} sequence hashes."
        )

    with app.app_context():
        db.create_all()
        _seed_model_versions(app)
        email = app.config.get("BOOTSTRAP_ADMIN_EMAIL")
        password = app.config.get("BOOTSTRAP_ADMIN_PASSWORD")
        if email and password:
            _ensure_admin(email, password, app.config.get("BOOTSTRAP_ADMIN_NAME", "CAFA Administrator"))

    return app


def _ensure_admin(email: str, password: str, full_name: str) -> None:
    email = email.strip().lower()
    user = db.session.scalar(db.select(User).where(User.email == email))
    if user is None:
        user = User(full_name=full_name.strip(), email=email, role="admin", status=True)
        user.set_password(password)
        db.session.add(user)
        db.session.commit()


def _seed_model_versions(app: Flask) -> None:
    """Register every supplied model report once, keeping V4 active.

    The project ships V2/V3/V4 evidence and weight artifacts.  Only V4 is used
    by the inference adapter, but retaining the other versions in metadata makes
    the evaluation and administrator screens reproducible and honest about what
    is available for future adapters.
    """
    artifact_dir = Path(app.config["ARTIFACT_DIR"])
    models_dir = artifact_dir / "models"
    reports_dir = artifact_dir / "reports"
    versions = (
        ("V2", models_dir / "cafa6_v2_esm_head.pt", reports_dir / "training_report_v3.json"),
        ("V3", models_dir / "cafa6_v3_core_model.joblib", reports_dir / "training_report_v3.json"),
        ("V4", models_dir / "cafa6_v4_core_model.joblib", reports_dir / "training_report_v4.json"),
    )
    changed = False
    for version_name, artifact_path, report_path in versions:
        version = db.session.scalar(
            db.select(ModelVersion).where(ModelVersion.version == version_name)
        )
        metrics = report_path.read_text(encoding="utf-8") if report_path.exists() else None
        if version is None:
            version = ModelVersion(
                version=version_name,
                artifact_path=str(artifact_path),
                metrics_json=metrics,
                active=version_name == "V4",
            )
            db.session.add(version)
            changed = True
        else:
            # Refresh paths/metrics when a user drops a newer supplied artifact
            # into the configured artifact directory.
            if version.artifact_path != str(artifact_path) or version.metrics_json != metrics:
                version.artifact_path = str(artifact_path)
                version.metrics_json = metrics
                changed = True
            desired_active = version_name == "V4"
            if version.active != desired_active:
                version.active = desired_active
                changed = True
    if changed:
        db.session.commit()
