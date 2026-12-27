from __future__ import annotations

import csv
import io
import json
from pathlib import Path

from flask import Blueprint, Response, current_app, jsonify, request, send_from_directory
from flask_login import current_user, login_required
from sqlalchemy import func

from ..extensions import db
from ..models import Prediction, ProteinSequence


core_bp = Blueprint("core", __name__)


@core_bp.get("/api/health")
def health():
    service = current_app.extensions["model_service"]
    status = service.status()
    database_ok = True
    try:
        db.session.execute(db.select(1)).scalar()
    except Exception:
        database_ok = False
    code = 200 if status["ready"] and database_ok else 503
    return jsonify({"status": "healthy" if code == 200 else "degraded", "database": database_ok, "model": status}), code


@core_bp.get("/api/model")
@login_required
def model_info():
    service = current_app.extensions["model_service"]
    return jsonify({"status": service.status(), "evaluation": service.evaluation()})


@core_bp.get("/api/evaluation")
@login_required
def evaluation():
    service = current_app.extensions["model_service"]
    return jsonify(service.evaluation())


@core_bp.get("/api/evaluation/export")
@login_required
def export_evaluation():
    """Export the supplied CAFA-6 evaluation evidence as JSON or CSV."""
    service = current_app.extensions["model_service"]
    report = service.evaluation()
    export_format = request.args.get("format", "json").lower()
    if export_format == "json":
        return Response(
            json.dumps(report, indent=2),
            mimetype="application/json",
            headers={"Content-Disposition": 'attachment; filename="cafa6_v4_evaluation.json"'},
        )
    if export_format != "csv":
        return jsonify({"error": "Supported evaluation export formats are json and csv."}), 400
    output = io.StringIO()
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["model", "mean_wfmax", "mf_wfmax", "bp_wfmax", "cc_wfmax"])
    for row in report.get("comparison", []):
        writer.writerow(
            [
                row.get("Model", ""),
                row.get("Mean wFmax", ""),
                row.get("MF wFmax", ""),
                row.get("BP wFmax", ""),
                row.get("CC wFmax", ""),
            ]
        )
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": 'attachment; filename="cafa6_v4_evaluation.csv"'},
    )


@core_bp.get("/api/model/versions")
@login_required
def model_versions():
    service = current_app.extensions["model_service"]
    return jsonify({"models": service.available_models()})


@core_bp.get("/api/dashboard/stats")
@login_required
def dashboard_stats():
    user_filter = [] if current_user.role == "admin" else [ProteinSequence.user_id == current_user.id]
    sequence_count = db.session.scalar(db.select(func.count(ProteinSequence.id)).where(*user_filter)) or 0
    prediction_query = db.select(func.count(Prediction.id), func.avg(Prediction.confidence_score)).join(
        ProteinSequence
    )
    if user_filter:
        prediction_query = prediction_query.where(*user_filter)
    prediction_count, avg_confidence = db.session.execute(prediction_query).one()
    latest_query = db.select(Prediction).join(ProteinSequence).order_by(Prediction.generated_at.desc()).limit(5)
    if user_filter:
        latest_query = latest_query.where(*user_filter)
    latest = [_serialize_summary(prediction) for prediction in db.session.scalars(latest_query).all()]
    return jsonify(
        {
            "sequences": sequence_count,
            "predictions": prediction_count or 0,
            "average_confidence": round(float(avg_confidence or 0), 4),
            "latest": latest,
            "model": current_app.extensions["model_service"].status(),
        }
    )


@core_bp.get("/artifacts/model_comparison_v4.png")
@login_required
def model_comparison_image():
    reports_dir = Path(current_app.config["ARTIFACT_DIR"]) / "reports"
    return send_from_directory(reports_dir, "model_comparison_v4.png")


def _serialize_summary(prediction: Prediction) -> dict:
    return {
        "id": prediction.id,
        "protein_id": prediction.sequence.protein_id,
        "sequence_length": prediction.sequence.sequence_length,
        "confidence_score": round(prediction.confidence_score, 6),
        "terms_count": len(prediction.terms),
        "inference_mode": prediction.inference_mode,
        "generated_at": prediction.generated_at.isoformat(),
    }
