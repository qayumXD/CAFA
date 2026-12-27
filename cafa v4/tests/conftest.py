from __future__ import annotations

import sys
from pathlib import Path

import pytest


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app import create_app
from app.extensions import db
from app.models import User


@pytest.fixture()
def app(tmp_path):
    application = create_app(
        {
            "TESTING": True,
            "SECRET_KEY": "test-secret",
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
            "DATA_DIR": tmp_path,
            "ARTIFACT_DIR": PROJECT_ROOT / "artifacts",
            "BOOTSTRAP_ADMIN_EMAIL": None,
            "BOOTSTRAP_ADMIN_PASSWORD": None,
        }
    )
    with application.app_context():
        admin = User(full_name="Test Admin", email="admin@example.com", role="admin", status=True)
        admin.set_password("AdminPassword1")
        db.session.add(admin)
        db.session.commit()
    yield application


@pytest.fixture()
def client(app):
    return app.test_client()


def register(client, email="researcher@example.com"):
    response = client.post(
        "/api/auth/register",
        json={"full_name": "Test Researcher", "email": email, "password": "ResearchPass1"},
    )
    assert response.status_code == 201
    return response.get_json()


def login_admin(client):
    response = client.post(
        "/api/auth/login", json={"email": "admin@example.com", "password": "AdminPassword1"}
    )
    assert response.status_code == 200
    return response.get_json()
