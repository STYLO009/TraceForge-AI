"""Health/version contract tests (DB optional — degrades gracefully)."""

from fastapi.testclient import TestClient

from app.main import app


def test_version_endpoint():
    with TestClient(app) as client:
        res = client.get("/version")
        assert res.status_code == 200
        body = res.json()
        assert body["service"] == "traceforge-ai"
        assert "version" in body
        assert "llm_model" in body


def test_health_shape_and_provenance_flags():
    with TestClient(app) as client:
        res = client.get("/health")
        # 200 when Postgres reachable, 503 otherwise — shape must hold either way.
        assert res.status_code in (200, 503)
        body = res.json()
        assert body["status"] in ("ok", "degraded")
        assert set(body["checks"]) == {"postgres", "qdrant", "llm"}
        # Simulated telemetry provenance must always be reported.
        assert body["telemetry_simulated"] is True
        assert "simulated" in body["data_source"]


def test_ready_reflects_postgres():
    with TestClient(app) as client:
        res = client.get("/ready")
        assert res.status_code in (200, 503)
        assert res.json()["ready"] == (res.status_code == 200)


def test_error_envelope_shape():
    with TestClient(app) as client:
        res = client.get("/does-not-exist")
        assert res.status_code == 404
        body = res.json()
        assert "error" in body
        assert "code" in body["error"]
        assert "message" in body["error"]


def test_request_id_header_propagates():
    with TestClient(app) as client:
        res = client.get("/version", headers={"X-Request-Id": "abc123"})
        assert res.headers.get("X-Request-Id") == "abc123"
