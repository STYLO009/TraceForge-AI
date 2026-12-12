"""LLM router endpoints: chat (OpenAI-compatible), model catalog, status."""

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.ratelimit import ai_limiter, enforce
from app.core.security import verify_service_token
from app.llm import router as llm

router = APIRouter(tags=["llm"])


class ChatMessage(BaseModel):
    role: str = Field(pattern="^(system|user|assistant)$")
    content: str = Field(min_length=1, max_length=20_000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=50)
    model: str | None = Field(default=None, max_length=300)
    temperature: float | None = Field(default=None, ge=0.0, le=2.0)
    max_tokens: int | None = Field(default=None, ge=1, le=8192)


@router.post("/chat")
async def chat(
    body: ChatRequest,
    request: Request,
    scope: dict = Depends(verify_service_token),
) -> dict:
    """OpenAI-compatible chat completion with automatic provider failover.

    ``model`` may be omitted (provider defaults), a bare model name, or
    ``provider/model`` (e.g. ``huggingface/meta-llama/Llama-3.3-70B-Instruct``)
    to pin a specific backend.
    """
    enforce(ai_limiter, request, "llm.chat", scope)
    result = await llm.chat(
        [m.model_dump() for m in body.messages],
        model=body.model,
        temperature=body.temperature,
        max_tokens=body.max_tokens,
    )
    return {
        "reply": result.text,
        "provider": result.provider,
        "model": result.model,
        "usage": result.usage,
        "latency_ms": result.latency_ms,
        "failovers": result.attempts,
        "routed_by": "traceforge-model-router",
    }


@router.get("/models")
async def models(scope: dict = Depends(verify_service_token)) -> dict:
    """Model catalog across all configured providers."""
    return {"models": llm.model_catalog()}


@router.get("/router/status")
async def router_status(scope: dict = Depends(verify_service_token)) -> dict:
    """Router configuration view — never exposes key material."""
    return {
        "order": [p.strip() for p in settings.llm_provider_order.split(",") if p.strip()],
        "providers": llm.provider_status(),
    }
