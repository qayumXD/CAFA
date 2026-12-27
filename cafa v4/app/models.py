from __future__ import annotations

import json
from datetime import datetime, timezone

from flask_login import UserMixin
from sqlalchemy import Index, UniqueConstraint
from werkzeug.security import check_password_hash, generate_password_hash

from .extensions import db


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="researcher")
    status = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    last_login_at = db.Column(db.DateTime(timezone=True))

    sequences = db.relationship("ProteinSequence", back_populates="user", cascade="all, delete-orphan")

    @property
    def is_active(self) -> bool:
        return bool(self.status)

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password, method="scrypt")

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "full_name": self.full_name,
            "email": self.email,
            "role": self.role,
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "last_login_at": self.last_login_at.isoformat() if self.last_login_at else None,
        }


class ProteinSequence(db.Model):
    __tablename__ = "protein_sequences"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    protein_id = db.Column(db.String(120), nullable=False)
    description = db.Column(db.String(500))
    fasta_string = db.Column(db.Text, nullable=False)
    sequence_hash = db.Column(db.String(64), nullable=False, index=True)
    sequence_length = db.Column(db.Integer, nullable=False)
    iupac_status = db.Column(db.String(20), nullable=False, default="Valid")
    upload_date = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    user = db.relationship("User", back_populates="sequences")
    prediction = db.relationship(
        "Prediction", back_populates="sequence", uselist=False, cascade="all, delete-orphan"
    )


class Prediction(db.Model):
    __tablename__ = "predictions"

    id = db.Column(db.Integer, primary_key=True)
    sequence_id = db.Column(
        db.Integer, db.ForeignKey("protein_sequences.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    model_version = db.Column(db.String(20), nullable=False, default="V4")
    status = db.Column(db.String(20), nullable=False, default="completed")
    inference_mode = db.Column(db.String(40), nullable=False)
    matched_protein_id = db.Column(db.String(120))
    confidence_score = db.Column(db.Float, nullable=False, default=0.0)
    confidence_threshold = db.Column(db.Float, nullable=False, default=0.70)
    similarity = db.Column(db.Float)
    execution_ms = db.Column(db.Integer, nullable=False, default=0)
    message = db.Column(db.String(500))
    generated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    sequence = db.relationship("ProteinSequence", back_populates="prediction")
    terms = db.relationship(
        "PredictionTerm",
        back_populates="prediction",
        cascade="all, delete-orphan",
        order_by="PredictionTerm.rank",
    )


class PredictionTerm(db.Model):
    __tablename__ = "prediction_terms"
    __table_args__ = (
        UniqueConstraint("prediction_id", "go_code", name="uq_prediction_go_code"),
        Index("ix_prediction_score", "prediction_id", "score"),
    )

    id = db.Column(db.Integer, primary_key=True)
    prediction_id = db.Column(
        db.Integer, db.ForeignKey("predictions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    go_code = db.Column(db.String(15), nullable=False, index=True)
    function_name = db.Column(db.String(180), nullable=False)
    category = db.Column(db.String(2), nullable=False, index=True)
    score = db.Column(db.Float, nullable=False)
    rank = db.Column(db.Integer, nullable=False)

    prediction = db.relationship("Prediction", back_populates="terms")


class ModelVersion(db.Model):
    __tablename__ = "model_versions"

    id = db.Column(db.Integer, primary_key=True)
    version = db.Column(db.String(20), unique=True, nullable=False)
    artifact_path = db.Column(db.String(500), nullable=False)
    metrics_json = db.Column(db.Text)
    active = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    @property
    def metrics(self) -> dict:
        try:
            return json.loads(self.metrics_json or "{}")
        except json.JSONDecodeError:
            return {}


class AuditLog(db.Model):
    __tablename__ = "audit_logs"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), index=True)
    action = db.Column(db.String(80), nullable=False, index=True)
    entity_type = db.Column(db.String(50))
    entity_id = db.Column(db.String(80))
    details_json = db.Column(db.Text)
    ip_address = db.Column(db.String(64))
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    user = db.relationship("User")

    @property
    def details(self) -> dict:
        try:
            return json.loads(self.details_json or "{}")
        except json.JSONDecodeError:
            return {}


def write_audit(
    action: str,
    user_id: int | None = None,
    entity_type: str | None = None,
    entity_id: str | None = None,
    details: dict | None = None,
    ip_address: str | None = None,
) -> None:
    db.session.add(
        AuditLog(
            user_id=user_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details_json=json.dumps(details or {}, separators=(",", ":")),
            ip_address=ip_address,
        )
    )
