"""Model router tests: failover order, error contracts, secret hygiene.

HTTP is stubbed at ``app.llm.router._post_chat`` — no network in unit tests.
"""

from __future__ import annotations

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.errors import AIError
from app.llm import router as llm
from app.main import app

BEARER = {"Authorization": f"Bearer {settings.ai_service_token}"}
MESSAGES = [{"role": "user", "content": "hi"}]


def _resp(status: int, body: dict | None = None) -> httpx.Response:
    return httpx.Response(
        status,
        json=body if body is not None else {"error": {"message": "boom"}},
        request=httpx.Request("POST", "https://example.test/v1/chat/completions"),
    )


def _ok(content: str = "hello from model") -> httpx.Response:
    return _resp(
        200,
        {
            "model": "test-model",
            "choices": [{"message": {"role": "assistant", "content": content}}],
            "usage": {"prompt_tokens": 3, "completion_tokens": 5},
        },
    )


# --- unit: provider resolution -------------------------------------------


def test_provider_without_key_is_disabled(monkeypatch):
    monkeypatch.setattr(settings, "hf_token", None)
    monkeypatch.setattr(settings, "openrouter_api_key", None)
    by_name = {p.name: p for p in llm.build_providers()}
    assert set(by_name) == {"huggingface", "openrouter", "local"}
    assert by_name["huggingface"].enabled is False
    assert by_name["openrouter"].enabled is False
    assert by_name["local"].enabled is True
    assert [p.name for p in llm.enabled_providers()] == ["local"]


def test_provider_order_is_authoritative(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider_order", "local,huggingface")
    monkeypatch.setattr(settings, "hf_token", "hf-test-token")
    assert [p.name for p in llm.build_providers()] == ["local", "huggingface"]


def test_unknown_order_entries_are_ignored(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider_order", "nope,local")
    assert [p.name for p in llm.build_providers()] == ["local"]


# --- unit: chat failover --------------------------------------------------


async def test_failover_to_next_provider(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider_order", "huggingface,local")
    monkeypatch.setattr(settings, "hf_token", "hf-test-token")
    calls: list[str] = []

    async def fake_post(url, headers, payload, timeout):
        calls.append(url)
        if "huggingface" in url:
            return _resp(503, {"error": {"message": "model overloaded"}})
        return _ok("local answered")

    monkeypatch.setattr(llm, "_post_chat", fake_post)
    result = await llm.chat(MESSAGES)

    assert result.provider == "local"
    assert result.text == "local answered"
    assert len(calls) == 2
    assert result.attempts[0]["provider"] == "huggingface"
    assert result.attempts[0]["status"] == 503


async def test_connection_error_fails_over(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider_order", "huggingface,local")
    monkeypatch.setattr(settings, "hf_token", "hf-test-token")

    async def fake_post(url, headers, payload, timeout):
        if "huggingface" in url:
            raise httpx.ConnectError("no route to host")
        return _ok()

    monkeypatch.setattr(llm, "_post_chat", fake_post)
    result = await llm.chat(MESSAGES)
    assert result.provider == "local"
    assert result.attempts[0]["error"] == "ConnectError"


async def test_all_providers_fail_raises_503_with_attempts(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider_order", "huggingface,local")
    monkeypatch.setattr(settings, "hf_token", "hf-test-token")

    async def fake_post(url, headers, payload, timeout):
        return _resp(503, {"error": {"message": "down"}})

    monkeypatch.setattr(llm, "_post_chat", fake_post)
    with pytest.raises(AIError) as exc:
        await llm.chat(MESSAGES)

    assert exc.value.status_code == 503
    assert exc.value.code == "llm_unavailable"
    assert [a["provider"] for a in exc.value.details["attempts"]] == ["huggingface", "local"]


async def test_client_error_does_not_failover(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider_order", "huggingface,local")
    monkeypatch.setattr(settings, "hf_token", "hf-test-token")
    calls: list[str] = []

    async def fake_post(url, headers, payload, timeout):
        calls.append(url)
        return _resp(400, {"error": {"message": "context_length_exceeded"}})

    monkeypatch.setattr(llm, "_post_chat", fake_post)
    with pytest.raises(AIError) as exc:
        await llm.chat(MESSAGES)

    assert exc.value.status_code == 400
    assert exc.value.code == "llm_bad_request"
    assert len(calls) == 1  # no silent failover on a bad request


async def test_no_provider_configured_returns_503(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider_order", "huggingface")
    monkeypatch.setattr(settings, "hf_token", None)
    with pytest.raises(AIError) as exc:
        await llm.chat(MESSAGES)
    assert exc.value.status_code == 503
    assert exc.value.code == "llm_unavailable"


async def test_prefix_routing_pins_provider(monkeypatch):
    monkeypatch.setattr(settings, "llm_provider_order", "huggingface,local")
    monkeypatch.setattr(settings, "hf_token", "hf-test-token")
    calls: list[str] = []

    async def fake_post(url, headers, payload, timeout):
        calls.append(url)
        assert payload["model"] == "some/model"  # prefix stripped
        return _ok()

    monkeypatch.setattr(llm, "_post_chat", fake_post)
    result = await llm.chat(MESSAGES, model="local/some/model")
    assert result.provider == "local"
    assert len(calls) == 1  # pinned: no other provider tried


# --- API contract ---------------------------------------------------------


def test_chat_endpoint_requires_auth():
    with TestClient(app) as client:
        res = client.post("/api/v1/chat", json={"messages": MESSAGES})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "missing_credentials"


def test_chat_endpoint_returns_routed_reply(monkeypatch):
    async def fake_post(url, headers, payload, timeout):
        return _ok("router says hi")

    monkeypatch.setattr(llm, "_post_chat", fake_post)
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/chat",
            headers=BEARER,
            json={"messages": MESSAGES, "max_tokens": 64},
        )
    assert res.status_code == 200
    body = res.json()
    assert body["reply"] == "router says hi"
    assert body["routed_by"] == "traceforge-model-router"
    assert body["provider"] in ("huggingface", "openrouter", "local")
    assert "usage" in body and "latency_ms" in body


def test_chat_endpoint_validates_payload():
    with TestClient(app) as client:
        res = client.post("/api/v1/chat", headers=BEARER, json={"messages": []})
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "validation_error"


def test_router_status_never_leaks_secrets():
    with TestClient(app) as client:
        res = client.get("/api/v1/router/status", headers=BEARER)
    assert res.status_code == 200
    body = res.json()
    assert body["order"] == [
        p.strip() for p in settings.llm_provider_order.split(",") if p.strip()
    ]
    assert {p["name"] for p in body["providers"]} == {"huggingface", "openrouter", "local"}
    # Secret hygiene: no credential material anywhere in the payload.
    for secret in filter(
        None, (settings.ai_service_token, settings.llm_api_key, settings.hf_token)
    ):
        assert secret not in res.text
    for provider in body["providers"]:
        assert set(provider) == {"name", "enabled", "base_url", "model", "api_key_configured"}


def test_models_catalog_shape():
    with TestClient(app) as client:
        res = client.get("/api/v1/models", headers=BEARER)
    assert res.status_code == 200
    models = res.json()["models"]
    assert len(models) == 3
    for m in models:
        assert m["id"].startswith(f"{m['provider']}/")
        assert isinstance(m["enabled"], bool)
