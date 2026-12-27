from __future__ import annotations

from .conftest import login_admin, register


EXACT_FASTA = ">A0A0C5B5G6 supplied test protein\nMRWQEMGYIFYPRKLR"


def test_health_reports_model_and_database(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["database"] is True
    assert payload["model"]["version"] == "V4"
    assert payload["model"]["candidate_go_terms"] == 40122


def test_registration_csrf_and_exact_prediction(client):
    account = register(client)
    rejected = client.post("/api/predictions", json={"fasta": EXACT_FASTA, "threshold": 0.7})
    assert rejected.status_code == 403

    response = client.post(
        "/api/predictions",
        json={"fasta": EXACT_FASTA, "threshold": 0.7},
        headers={"X-CSRF-Token": account["csrf_token"]},
    )
    assert response.status_code == 201
    prediction = response.get_json()["predictions"][0]
    assert prediction["inference_mode"] == "v4_exact"
    assert prediction["matched_protein_id"] == "A0A0C5B5G6"
    assert prediction["terms_count"] > 0
    assert prediction["confidence_score"] > 0.99

    history = client.get("/api/predictions").get_json()
    assert history["total"] == 1
    detail = client.get(f"/api/predictions/{prediction['id']}")
    assert detail.status_code == 200
    export = client.get(f"/api/predictions/{prediction['id']}/export?format=tsv")
    assert export.status_code == 200
    assert b"protein_id\tgo_term\tcategory\tconfidence" in export.data


def test_invalid_amino_acid_is_rejected(client):
    account = register(client)
    response = client.post(
        "/api/predictions",
        json={"fasta": ">bad\nMTEYKLVVVG123", "threshold": 0.7},
        headers={"X-CSRF-Token": account["csrf_token"]},
    )
    assert response.status_code == 400
    assert "invalid amino-acid" in response.get_json()["error"]


def test_researcher_cannot_access_admin_api(client):
    register(client)
    assert client.get("/api/admin/system").status_code == 403


def test_admin_can_list_users_and_reload_model(client):
    account = login_admin(client)
    users = client.get("/api/admin/users")
    assert users.status_code == 200
    assert users.get_json()["users"][0]["role"] == "admin"
    reload_response = client.post(
        "/api/admin/model/reload", headers={"X-CSRF-Token": account["csrf_token"]}
    )
    assert reload_response.status_code == 200
    assert reload_response.get_json()["status"]["ready"] is True


def test_model_catalog_and_evaluation_exports(client):
    register(client)

    catalog = client.get("/api/model/versions")
    assert catalog.status_code == 200
    models = catalog.get_json()["models"]
    assert {model["version"] for model in models} == {"V2", "V3", "V4"}
    assert next(model for model in models if model["version"] == "V4")["active"] is True

    evaluation = client.get("/api/evaluation")
    assert evaluation.status_code == 200
    json_export = client.get("/api/evaluation/export?format=json")
    assert json_export.status_code == 200
    assert "attachment" in json_export.headers["Content-Disposition"]
    assert b'"comparison"' in json_export.data

    csv_export = client.get("/api/evaluation/export?format=csv")
    assert csv_export.status_code == 200
    assert b"model,mean_wfmax,mf_wfmax,bp_wfmax,cc_wfmax" in csv_export.data


def test_history_filters_and_profile_updates(client):
    account = register(client)
    response = client.post(
        "/api/predictions",
        json={"fasta": EXACT_FASTA, "threshold": 0.7},
        headers={"X-CSRF-Token": account["csrf_token"]},
    )
    assert response.status_code == 201
    prediction = response.get_json()["predictions"][0]
    go_code = prediction["terms"][0]["go_code"]
    category = prediction["terms"][0]["category"]

    by_term = client.get(f"/api/predictions?search={go_code}")
    assert by_term.status_code == 200
    assert by_term.get_json()["total"] == 1
    by_category = client.get(f"/api/predictions?category={category}&min_score=0.7")
    assert by_category.status_code == 200
    assert by_category.get_json()["total"] == 1
    assert client.get("/api/predictions?min_score=2").status_code == 400

    profile = client.patch(
        "/api/auth/profile",
        json={"full_name": "Updated Researcher"},
        headers={"X-CSRF-Token": account["csrf_token"]},
    )
    assert profile.status_code == 200
    assert profile.get_json()["user"]["full_name"] == "Updated Researcher"
    password = client.patch(
        "/api/auth/profile",
        json={"current_password": "ResearchPass1", "new_password": "NewResearch1"},
        headers={"X-CSRF-Token": account["csrf_token"]},
    )
    assert password.status_code == 200
    old_password = client.patch(
        "/api/auth/profile",
        json={"current_password": "ResearchPass1", "new_password": "AnotherResearch1"},
        headers={"X-CSRF-Token": account["csrf_token"]},
    )
    assert old_password.status_code == 400


def test_admin_model_catalog_endpoint(client):
    login_admin(client)
    response = client.get("/api/admin/models")
    assert response.status_code == 200
    assert response.get_json()["models"]
