from __future__ import annotations

import csv
import io
import json
from hashlib import sha256

from flask import Blueprint, Response, current_app, jsonify, request
from flask_login import current_user, login_required
from sqlalchemy import or_

from ..extensions import db
from ..models import Prediction, PredictionTerm, ProteinSequence, write_audit
from ..services.fasta import FastaValidationError, parse_fasta


predictions_bp = Blueprint("predictions", __name__, url_prefix="/api/predictions")


def _client_ip() -> str:
    return request.headers.get("X-Forwarded-For", request.remote_addr or "unknown").split(",")[0].strip()


@predictions_bp.post("")
@login_required
def create_prediction():
    if request.files:
        upload = request.files.get("file")
        if upload is None or not upload.filename:
            return jsonify({"error": "Choose a FASTA or text file."}), 400
        if not upload.filename.lower().endswith((".fasta", ".fa", ".faa", ".txt")):
            return jsonify({"error": "Use a .fasta, .fa, .faa, or .txt file."}), 400
        try:
            fasta_text = upload.read().decode("utf-8-sig")
        except UnicodeDecodeError:
            return jsonify({"error": "The uploaded file must be UTF-8 text."}), 400
        threshold_text = request.form.get("threshold")
    else:
        payload = request.get_json(silent=True) or {}
        fasta_text = str(payload.get("fasta", ""))
        threshold_text = payload.get("threshold")

    try:
        threshold = float(
            threshold_text
            if threshold_text is not None
            else current_app.config["DEFAULT_CONFIDENCE_THRESHOLD"]
        )
    except (TypeError, ValueError):
        return jsonify({"error": "Confidence threshold must be a number."}), 400
    if threshold < 0.05 or threshold > 1:
        return jsonify({"error": "Confidence threshold must be between 0.05 and 1.00."}), 400

    try:
        records = parse_fasta(fasta_text)
    except FastaValidationError as exc:
        return jsonify({"error": str(exc)}), 400

    service = current_app.extensions["model_service"]
    created: list[Prediction] = []
    try:
        for record in records:
            sequence = ProteinSequence(
                user_id=current_user.id,
                protein_id=record.protein_id,
                description=record.description,
                fasta_string=record.sequence,
                sequence_hash=record.sequence_hash,
                sequence_length=len(record.sequence),
                iupac_status="Valid",
            )
            db.session.add(sequence)
            db.session.flush()

            output = service.predict(record.sequence, record.protein_id, threshold)
            prediction = Prediction(
                sequence_id=sequence.id,
                model_version=output["model_version"],
                status="completed",
                inference_mode=output["inference_mode"],
                matched_protein_id=output["matched_protein_id"],
                confidence_score=output["confidence_score"],
                confidence_threshold=threshold,
                similarity=output["similarity"],
                execution_ms=output["execution_ms"],
                message=output["message"],
            )
            db.session.add(prediction)
            db.session.flush()
            for rank, term in enumerate(output["terms"], start=1):
                db.session.add(
                    PredictionTerm(
                        prediction_id=prediction.id,
                        go_code=term["go_code"],
                        function_name=term["function_name"],
                        category=term["category"],
                        score=term["score"],
                        rank=rank,
                    )
                )
            write_audit(
                "prediction.created",
                current_user.id,
                "prediction",
                str(prediction.id),
                {
                    "protein_id": record.protein_id,
                    "mode": output["inference_mode"],
                    "terms": len(output["terms"]),
                },
                _client_ip(),
            )
            created.append(prediction)
        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        current_app.logger.exception("Prediction failed")
        return jsonify({"error": "Prediction could not be completed. Check model status or contact an administrator."}), 500

    results = [_serialize_prediction(prediction) for prediction in created]
    return jsonify({"predictions": results, "count": len(results)}), 201


@predictions_bp.get("")
@login_required
def list_predictions():
    page = max(1, request.args.get("page", 1, type=int))
    per_page = min(50, max(5, request.args.get("per_page", 15, type=int)))
    search = request.args.get("search", "", type=str).strip()
    category = request.args.get("category", "", type=str).strip().upper()
    min_score = request.args.get("min_score", type=float)
    term_joined = False
    query = db.select(Prediction).join(ProteinSequence).order_by(Prediction.generated_at.desc())
    if current_user.role != "admin":
        query = query.where(ProteinSequence.user_id == current_user.id)
    if search:
        pattern = f"%{search}%"
        query = query.where(
            or_(
                ProteinSequence.protein_id.ilike(pattern),
                ProteinSequence.description.ilike(pattern),
                Prediction.inference_mode.ilike(pattern),
                PredictionTerm.go_code.ilike(pattern),
                PredictionTerm.function_name.ilike(pattern),
            )
        )
        query = query.outerjoin(PredictionTerm, PredictionTerm.prediction_id == Prediction.id).distinct()
        term_joined = True
    if category in {"MF", "BP", "CC"}:
        if not term_joined:
            query = query.join(PredictionTerm, PredictionTerm.prediction_id == Prediction.id)
            term_joined = True
        query = query.where(PredictionTerm.category == category).distinct()
    if min_score is not None:
        if not 0 <= min_score <= 1:
            return jsonify({"error": "min_score must be between 0 and 1."}), 400
        if not term_joined:
            query = query.join(PredictionTerm, PredictionTerm.prediction_id == Prediction.id)
            term_joined = True
        query = query.where(PredictionTerm.score >= min_score).distinct()
    pagination = db.paginate(query, page=page, per_page=per_page, error_out=False)
    return jsonify(
        {
            "items": [_serialize_summary(item) for item in pagination.items],
            "page": pagination.page,
            "pages": pagination.pages,
            "total": pagination.total,
            "per_page": pagination.per_page,
        }
    )


@predictions_bp.get("/<int:prediction_id>")
@login_required
def get_prediction(prediction_id: int):
    prediction = _authorized_prediction(prediction_id)
    if prediction is None:
        return jsonify({"error": "Prediction not found."}), 404
    return jsonify(_serialize_prediction(prediction))


@predictions_bp.delete("/<int:prediction_id>")
@login_required
def delete_prediction(prediction_id: int):
    prediction = _authorized_prediction(prediction_id)
    if prediction is None:
        return jsonify({"error": "Prediction not found."}), 404
    write_audit("prediction.deleted", current_user.id, "prediction", str(prediction.id))
    db.session.delete(prediction.sequence)
    db.session.commit()
    return jsonify({"message": "Prediction deleted."})


@predictions_bp.get("/<int:prediction_id>/export")
@login_required
def export_prediction(prediction_id: int):
    prediction = _authorized_prediction(prediction_id)
    if prediction is None:
        return jsonify({"error": "Prediction not found."}), 404
    export_format = request.args.get("format", "tsv").lower()
    safe_id = "".join(char for char in prediction.sequence.protein_id if char.isalnum() or char in "-_")
    if export_format == "json":
        body = json.dumps(_serialize_prediction(prediction), indent=2)
        return Response(
            body,
            mimetype="application/json",
            headers={"Content-Disposition": f'attachment; filename="{safe_id}_prediction.json"'},
        )
    if export_format != "tsv":
        return jsonify({"error": "Supported export formats are tsv and json."}), 400
    output = io.StringIO()
    writer = csv.writer(output, delimiter="\t", lineterminator="\n")
    writer.writerow(["protein_id", "go_term", "category", "confidence", "model_version"])
    for term in prediction.terms:
        writer.writerow(
            [prediction.sequence.protein_id, term.go_code, term.category, f"{term.score:.6f}", prediction.model_version]
        )
    return Response(
        output.getvalue(),
        mimetype="text/tab-separated-values",
        headers={"Content-Disposition": f'attachment; filename="{safe_id}_prediction.tsv"'},
    )


def _authorized_prediction(prediction_id: int) -> Prediction | None:
    prediction = db.session.get(Prediction, prediction_id)
    if prediction is None:
        return None
    if current_user.role != "admin" and prediction.sequence.user_id != current_user.id:
        return None
    return prediction


def _serialize_summary(prediction: Prediction) -> dict:
    return {
        "id": prediction.id,
        "protein_id": prediction.sequence.protein_id,
        "description": prediction.sequence.description,
        "sequence_length": prediction.sequence.sequence_length,
        "confidence_score": round(prediction.confidence_score, 6),
        "confidence_threshold": prediction.confidence_threshold,
        "terms_count": len(prediction.terms),
        "inference_mode": prediction.inference_mode,
        "status": prediction.status,
        "generated_at": prediction.generated_at.isoformat(),
    }


def _serialize_prediction(prediction: Prediction) -> dict:
    summary = _serialize_summary(prediction)
    categories = {"MF": 0, "BP": 0, "CC": 0}
    terms = []
    for term in prediction.terms:
        categories[term.category] = categories.get(term.category, 0) + 1
        terms.append(
            {
                "go_code": term.go_code,
                "function_name": term.function_name,
                "category": term.category,
                "score": round(term.score, 6),
                "rank": term.rank,
            }
        )
    summary.update(
        {
            "sequence": {
                "id": prediction.sequence.id,
                "protein_id": prediction.sequence.protein_id,
                "description": prediction.sequence.description,
                "length": prediction.sequence.sequence_length,
                "iupac_status": prediction.sequence.iupac_status,
                "sequence_hash": prediction.sequence.sequence_hash,
                "preview": prediction.sequence.fasta_string[:80],
            },
            "model_version": prediction.model_version,
            "matched_protein_id": prediction.matched_protein_id,
            "similarity": prediction.similarity,
            "execution_ms": prediction.execution_ms,
            "message": prediction.message,
            "categories": categories,
            "terms": terms,
        }
    )
    return summary
