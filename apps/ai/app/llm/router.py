"""Multi-provider model router: Hugging Face + OpenRouter + local llama.cpp.

Every provider speaks the OpenAI ``/chat/completions`` contract, so swapping
models is configuration, not code. Requests fail over along
``LLM_PROVIDER_ORDER`` (default: huggingface,local,openrouter) when a
provider is unconfigured, unreachable, rate-limited or erroring.

Secrets come from the environment only (HF_TOKEN, OPENROUTER_API_KEY) and
are never logged, echoed in errors, or returned by any endpoint.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from time import monotonic
from typing import Any

import httpx

from app.core.config import settings
from app.core.errors import AIError

logger = logging.getLogger("traceforge.ai.llm")

# Provider-side trouble worth failing over on (overload / transient).
RETRYABLE_STATUS = {408, 425, 429, 500, 502, 503, 504}
# Auth/model trouble: this provider can't serve the request, the next might.
SKIPPABLE_STATUS = {401, 403, 404}


@dataclass(frozen=True)
class Provider:
    """One OpenAI-compatible endpoint behind the router."""

    name: str
    base_url: str
    model: str
    api_key: str | None
    extra_headers: dict[str, str] = field(default_factory=dict)

    @property
    def enabled(self) -> bool:
        """A provider is usable when it has a base URL and (if needed) a key.

        The local llama.cpp server always ships with a placeholder key.
        """
        return bool(self.base_url) and bool(self.api_key)


def build_providers() -> list[Provider]:
    """Resolve configured providers in failover order (env-driven)."""
    catalog: dict[str, Provider] = {
        "huggingface": Provider(
            name="huggingface",
            base_url=settings.hf_base_url,
            model=settings.hf_chat_model,
            api_key=settings.hf_token,
        ),
        "openrouter": Provider(
            name="openrouter",
            base_url=settings.openrouter_base_url,
            model=settings.openrouter_model,
            api_key=settings.openrouter_api_key,
            extra_headers={"HTTP-Referer": settings.app_url, "X-Title": "TraceForge AI"},
        ),
        "local": Provider(
            name="local",
            base_url=settings.llm_base_url,
            model=settings.llm_model,
            api_key=settings.llm_api_key,
        ),
    }
    order = [name.strip().lower() for name in settings.llm_provider_order.split(",") if name.strip()]
    unknown = [name for name in order if name not in catalog]
    if unknown:
        logger.warning("llm_provider_order has unknown entries ignored: %s", unknown)
    # The order is authoritative: providers not listed are not used.
    return [catalog[name] for name in order if name in catalog]


def enabled_providers() -> list[Provider]:
    """Providers that can actually serve traffic right now."""
    return [p for p in build_providers() if p.enabled]


def provider_status() -> list[dict[str, Any]]:
    """Config-only view of the router — never includes key material."""
    return [
        {
            "name": p.name,
            "enabled": p.enabled,
            "base_url": p.base_url,
            "model": p.model,
            "api_key_configured": bool(p.api_key),
        }
        for p in build_providers()
    ]


def model_catalog() -> list[dict[str, Any]]:
    """Model ids in ``provider/model`` form (that prefix routes explicitly)."""
    return [
        {
            "id": f"{p.name}/{p.model}",
            "provider": p.name,
            "model": p.model,
            "enabled": p.enabled,
            "is_default": True,
        }
        for p in build_providers()
    ]


@dataclass
class ChatResult:
    """Outcome of a successful routed chat completion."""

    text: str
    provider: str
    model: str
    usage: dict[str, Any]
    latency_ms: float
    attempts: list[dict[str, Any]] = field(default_factory=list)


async def _post_chat(
    url: str, headers: dict[str, str], payload: dict[str, Any], timeout: float
) -> httpx.Response:
    """Single HTTP call to a provider (isolated so tests can stub it)."""
    async with httpx.AsyncClient(timeout=timeout) as client:
        return await client.post(url, json=payload, headers=headers)


def _safe_upstream_error(res: httpx.Response) -> str:
    """Short, secret-free reason string from an upstream error body."""
    try:
        body = res.json()
    except ValueError:
        return f"HTTP {res.status_code}"
    err = body.get("error") if isinstance(body, dict) else None
    if isinstance(err, dict):
        msg = err.get("message") or err.get("code") or ""
    elif isinstance(err, str):
        msg = err
    elif isinstance(body, dict):
        msg = body.get("detail") or body.get("message") or ""
    else:
        msg = ""
    return str(msg)[:200] or f"HTTP {res.status_code}"


def _resolve_targets(providers: list[Provider], model: str | None) -> list[tuple[Provider, str]]:
    """Map a requested model onto providers.

    - no model      -> each provider's default model, in failover order
    - "local/..."   -> only that provider (prefix routing)
    - plain string  -> try the name on every provider (404s fail over)
    """
    if not model:
        return [(p, p.model) for p in providers]
    prefix, sep, rest = model.partition("/")
    if sep:
        for p in providers:
            if p.name == prefix.lower():
                return [(p, rest)]
    return [(p, model) for p in providers]


async def chat(
    messages: list[dict[str, Any]],
    *,
    model: str | None = None,
    temperature: float | None = None,
    max_tokens: int | None = None,
    timeout: float | None = None,
) -> ChatResult:
    """Run a chat completion with automatic provider failover.

    Raises:
        AIError 400: the provider rejected the request itself (no failover).
        AIError 503: every configured provider failed (details list attempts).
    """
    providers = enabled_providers()
    if not providers:
        raise AIError(
            "llm_unavailable",
            "No LLM provider is configured. Set HF_TOKEN, OPENROUTER_API_KEY, "
            "or run a local llama.cpp server.",
            status_code=503,
            details={"providers": provider_status()},
        )

    attempts: list[dict[str, Any]] = []
    for provider, target_model in _resolve_targets(providers, model):
        url = f"{provider.base_url.rstrip('/')}/chat/completions"
        headers: dict[str, str] = {"Content-Type": "application/json", **provider.extra_headers}
        if provider.api_key:
            headers["Authorization"] = f"Bearer {provider.api_key}"
        payload: dict[str, Any] = {
            "model": target_model,
            "messages": messages,
            "temperature": settings.llm_temperature if temperature is None else temperature,
            "max_tokens": settings.llm_max_tokens if max_tokens is None else max_tokens,
        }

        start = monotonic()
        try:
            res = await _post_chat(url, headers, payload, timeout or settings.llm_timeout_sec)
        except httpx.HTTPError as exc:
            attempts.append({"provider": provider.name, "ok": False, "error": type(exc).__name__})
            logger.info("llm failover provider=%s reason=%s", provider.name, type(exc).__name__)
            continue
        latency_ms = (monotonic() - start) * 1000

        if res.status_code in RETRYABLE_STATUS or res.status_code in SKIPPABLE_STATUS:
            attempts.append(
                {
                    "provider": provider.name,
                    "ok": False,
                    "status": res.status_code,
                    "error": _safe_upstream_error(res),
                }
            )
            logger.info("llm failover provider=%s status=%s", provider.name, res.status_code)
            continue

        if res.status_code >= 400:
            # Genuine client error — failover would just hide it.
            raise AIError(
                "llm_bad_request",
                "The model provider rejected the request.",
                status_code=400,
                details={
                    "provider": provider.name,
                    "upstream_status": res.status_code,
                    "upstream_error": _safe_upstream_error(res),
                },
            )

        try:
            data = res.json()
            text = data["choices"][0]["message"]["content"] or ""
        except (ValueError, KeyError, IndexError, TypeError):
            attempts.append({"provider": provider.name, "ok": False, "error": "malformed_response"})
            logger.info("llm failover provider=%s reason=malformed_response", provider.name)
            continue

        return ChatResult(
            text=text,
            provider=provider.name,
            model=data.get("model") or target_model,
            usage=data.get("usage") or {},
            latency_ms=round(latency_ms, 1),
            attempts=attempts,
        )

    raise AIError(
        "llm_unavailable",
        "All configured LLM providers failed.",
        status_code=503,
        details={"attempts": attempts},
    )
