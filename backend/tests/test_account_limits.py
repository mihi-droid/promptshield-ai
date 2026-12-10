import io
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from urllib.error import HTTPError

from app import account_auth
from app.detector.rule_engine import RULES
from main import account_scan_times, app, scan_times


@pytest.fixture
def client(monkeypatch):
    scan_times.clear()
    account_scan_times.clear()
    monkeypatch.setattr("main.MAX_ACCOUNT_SCANS_PER_MINUTE", 1)
    monkeypatch.setattr(account_auth, "configured", True)
    monkeypatch.setattr(account_auth, "SUPABASE_URL", "https://project.supabase.co")

    class AuthService:
        def open(self, request, timeout):
            assert request.full_url == "https://project.supabase.co/auth/v1/user"
            token = request.headers["Authorization"].split()[1]
            identities = {
                "valid-a": "00000000-0000-4000-8000-000000000001",
                "valid-b": "00000000-0000-4000-8000-000000000002",
            }
            if token not in identities:
                raise HTTPError(request.full_url, 401, "Invalid session", None, None)
            return io.BytesIO(json.dumps({"id": identities[token], "role": "authenticated"}).encode())

    monkeypatch.setattr(account_auth, "build_opener", lambda *_: AuthService())
    yield TestClient(app)
    scan_times.clear()
    account_scan_times.clear()


def test_caps_report_configured_auth(client):
    assert client.get("/api/v1/capabilities").json() == {"account_rate_limits": True}


def test_verified_accounts_have_independent_budgets(client):
    payload = {"prompt": "Summarize these notes."}
    url = "/api/v1/scan"
    a = {"Authorization": "Bearer valid-a"}
    b = {"Authorization": "Bearer valid-b"}
    assert client.post(url, json=payload, headers=a).status_code == 200
    denied = client.post(url, json=payload, headers={**a, "X-User-Id": "valid-b"})
    assert denied.status_code == 429
    assert denied.headers["Retry-After"] == "60"
    assert client.post(url, json=payload, headers=b).status_code == 200
    assert client.post(url, json=payload).status_code == 200


@pytest.mark.parametrize("authorization", ["Basic valid-a", "Bearer forged", "Bearer"])
def test_invalid_credentials_are_rejected(client, authorization):
    response = client.post(
        "/api/v1/scan", json={"prompt": "Summarize these notes."},
        headers={"Authorization": authorization},
    )
    assert response.status_code == 401
    assert not account_scan_times


def test_threat_library_matches_active_rules():
    catalog_path = Path(__file__).resolve().parents[2] / "frontend/src/threatCatalog.json"
    catalog = json.loads(catalog_path.read_text())
    assert {item["id"]: (item["category"], item["explanation"], item["mitigation"]) for item in catalog} == {
        rule.id: (rule.category, rule.explanation, rule.recommendation) for rule in RULES
    }
