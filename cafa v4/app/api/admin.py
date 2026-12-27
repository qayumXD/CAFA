from __future__ import annotations

from functools import wraps

from flask import Blueprint, current_app, jsonify, request
from flask_login import current_user, login_required
from sqlalchemy import func

from ..extensions import db
from ..models import AuditLog, Prediction, ProteinSequence, User, write_audit


admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


def admin_required(view):
    @wraps(view)
    @login_required
    def wrapped(*args, **kwargs):
        if current_user.role != "admin":
            return jsonify({"error": "Administrator access is required."}), 403
        return view(*args, **kwargs)

    return wrapped


@admin_bp.get("/system")
@admin_required
def system_status():
    counts = {
        "users": db.session.scalar(db.select(func.count(User.id))) or 0,
        "active_users": db.session.scalar(db.select(func.count(User.id)).where(User.status.is_(True))) or 0,
        "sequences": db.session.scalar(db.select(func.count(ProteinSequence.id))) or 0,
        "predictions": db.session.scalar(db.select(func.count(Prediction.id))) or 0,
        "audit_events": db.session.scalar(db.select(func.count(AuditLog.id))) or 0,
    }
    return jsonify({"counts": counts, "model": current_app.extensions["model_service"].status()})


@admin_bp.get("/models")
@admin_required
def model_catalog():
    """Show every supplied model artifact and which adapter is active."""
    service = current_app.extensions["model_service"]
    return jsonify({"models": service.available_models()})


@admin_bp.get("/users")
@admin_required
def list_users():
    users = db.session.scalars(db.select(User).order_by(User.created_at.desc())).all()
    return jsonify({"users": [user.to_dict() for user in users]})


@admin_bp.patch("/users/<int:user_id>")
@admin_required
def update_user(user_id: int):
    user = db.session.get(User, user_id)
    if user is None:
        return jsonify({"error": "User not found."}), 404
    payload = request.get_json(silent=True) or {}
    if user.id == current_user.id and payload.get("status") is False:
        return jsonify({"error": "You cannot deactivate your own account."}), 400
    if "status" in payload:
        user.status = bool(payload["status"])
    if "role" in payload:
        role = str(payload["role"]).lower()
        if role not in {"admin", "researcher"}:
            return jsonify({"error": "Role must be admin or researcher."}), 400
        if user.id == current_user.id and role != "admin":
            return jsonify({"error": "You cannot remove your own administrator role."}), 400
        user.role = role
    write_audit(
        "admin.user_updated",
        current_user.id,
        "user",
        str(user.id),
        {"role": user.role, "status": user.status},
    )
    db.session.commit()
    return jsonify({"user": user.to_dict()})


@admin_bp.get("/audit")
@admin_required
def audit_log():
    limit = min(200, max(10, request.args.get("limit", 50, type=int)))
    rows = db.session.scalars(db.select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)).all()
    return jsonify(
        {
            "events": [
                {
                    "id": row.id,
                    "user": row.user.full_name if row.user else "System",
                    "action": row.action,
                    "entity_type": row.entity_type,
                    "entity_id": row.entity_id,
                    "details": row.details,
                    "ip_address": row.ip_address,
                    "created_at": row.created_at.isoformat(),
                }
                for row in rows
            ]
        }
    )


@admin_bp.post("/model/reload")
@admin_required
def reload_model():
    status = current_app.extensions["model_service"].reload()
    write_audit("admin.model_reloaded", current_user.id, "model", "V4", {"ready": status["ready"]})
    db.session.commit()
    return jsonify({"message": "Model artifacts reloaded.", "status": status})


@admin_bp.post("/model/index")
@admin_required
def build_model_index():
    """Build the optional local exact-lookup index from the supplied V4 files."""
    payload = request.get_json(silent=True) or {}
    try:
        min_score = float(payload.get("min_score", current_app.config["DEFAULT_CONFIDENCE_THRESHOLD"]))
    except (TypeError, ValueError):
        return jsonify({"error": "min_score must be a number."}), 400
    if not 0 <= min_score <= 1:
        return jsonify({"error": "min_score must be between 0 and 1."}), 400
    try:
        summary = current_app.extensions["model_service"].build_full_index(min_score=min_score)
    except FileNotFoundError as exc:
        return jsonify({"error": str(exc)}), 400
    write_audit(
        "admin.model_index_built",
        current_user.id,
        "model",
        "V4",
        {"min_score": min_score, **summary},
    )
    db.session.commit()
    return jsonify({"message": "The V4 lookup index is ready.", "summary": summary}), 201
