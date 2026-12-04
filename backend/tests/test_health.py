from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_health_reports_api_liveness():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "promptshield-api",
        "version": app.version,
    }


def test_health_rejects_unsupported_method():
    assert client.post("/health").status_code == 405
