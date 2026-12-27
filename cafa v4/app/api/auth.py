from __future__ import annotations

import re
import secrets
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

from flask import Blueprint, jsonify, request, session
from flask_login import current_user, login_required, login_user, logout_user

from ..extensions import db
from ..models import User, write_audit


auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
LOGIN_ATTEMPTS: dict[str, deque[datetime]] = defaultdict(deque)


def _client_ip() -> str:
    return request.headers.get("X-Forwarded-For", request.remote_addr or "unknown").split(",")[0].strip()


def _rate_limited(key: str) -> bool:
    now = datetime.now(timezone.utc)
    window = LOGIN_ATTEMPTS[key]
    while window and now - window[0] > timedelta(minutes=10):
        window.popleft()
    return len(window) >= 8


@auth_bp.post("/register")
def register():
    payload = request.get_json(silent=True) or {}
    full_name = str(payload.get("full_name", "")).strip()
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    errors = {}
    if len(full_name) < 2 or len(full_name) > 100:
        errors["full_name"] = "Enter a name between 2 and 100 characters."
    if not EMAIL_RE.match(email) or len(email) > 150:
        errors["email"] = "Enter a valid email address."
    if len(password) < 10 or not any(char.isupper() for char in password) or not any(
        char.isdigit() for char in password
    ):
        errors["password"] = "Use at least 10 characters with an uppercase letter and a number."
    if errors:
        return jsonify({"error": "Please correct the highlighted fields.", "fields": errors}), 400
    if db.session.scalar(db.select(User).where(User.email == email)):
        return jsonify({"error": "An account with this email already exists."}), 409

    user = User(full_name=full_name, email=email, role="researcher", status=True)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()
    write_audit("account.register", user.id, "user", str(user.id), ip_address=_client_ip())
    db.session.commit()
    session.clear()
    login_user(user)
    session["csrf_token"] = secrets.token_urlsafe(32)
    return jsonify({"user": user.to_dict(), "csrf_token": session["csrf_token"]}), 201


@auth_bp.post("/login")
def login():
    payload = request.get_json(silent=True) or {}
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    key = f"{_client_ip()}:{email}"
    if _rate_limited(key):
        return jsonify({"error": "Too many login attempts. Try again in a few minutes."}), 429

    user = db.session.scalar(db.select(User).where(User.email == email))
    if user is None or not user.status or not user.check_password(password):
        LOGIN_ATTEMPTS[key].append(datetime.now(timezone.utc))
        write_audit("account.login_failed", user.id if user else None, "user", None, ip_address=_client_ip())
        db.session.commit()
        return jsonify({"error": "Email or password is incorrect."}), 401

    LOGIN_ATTEMPTS.pop(key, None)
    session.clear()
    login_user(user, remember=bool(payload.get("remember")))
    session["csrf_token"] = secrets.token_urlsafe(32)
    user.last_login_at = datetime.now(timezone.utc)
    write_audit("account.login", user.id, "user", str(user.id), ip_address=_client_ip())
    db.session.commit()
    return jsonify({"user": user.to_dict(), "csrf_token": session["csrf_token"]})


@auth_bp.post("/logout")
@login_required
def logout():
    user_id = current_user.id
    write_audit("account.logout", user_id, "user", str(user_id), ip_address=_client_ip())
    db.session.commit()
    logout_user()
    session.clear()
    return jsonify({"message": "Signed out."})


@auth_bp.get("/me")
@login_required
def me():
    token = session.get("csrf_token") or secrets.token_urlsafe(32)
    session["csrf_token"] = token
    return jsonify({"user": current_user.to_dict(), "csrf_token": token})


@auth_bp.patch("/profile")
@login_required
def update_profile():
    payload = request.get_json(silent=True) or {}
    full_name = str(payload.get("full_name", current_user.full_name)).strip()
    if len(full_name) < 2 or len(full_name) > 100:
        return jsonify({"error": "Enter a name between 2 and 100 characters."}), 400
    current_user.full_name = full_name
    if payload.get("new_password"):
        current_password = str(payload.get("current_password", ""))
        new_password = str(payload.get("new_password", ""))
        if not current_user.check_password(current_password):
            return jsonify({"error": "Current password is incorrect."}), 400
        if len(new_password) < 10 or not any(char.isupper() for char in new_password) or not any(
            char.isdigit() for char in new_password
        ):
            return jsonify({"error": "The new password needs 10 characters, uppercase, and a number."}), 400
        current_user.set_password(new_password)
    write_audit("account.profile_updated", current_user.id, "user", str(current_user.id))
    db.session.commit()
    return jsonify({"user": current_user.to_dict()})
