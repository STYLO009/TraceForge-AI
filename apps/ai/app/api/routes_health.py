"""Health / readiness / version endpoints."""

from fastapi import APIRouter, Response
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.ratelimit import ai_limiter, enforce
from app.db.session import ping_db

router = APIRouter(tags=["health"])


@router.get("/health")
async def health(response: Response) -> dict:
    """Liveness + dependency probes. Never raises; degrades to status=degraded."""
    db_ok = await ping_db()

    qdrant_ok: bool | None = None
    try:
        import httpx

        async with httpx.AsyncClient(timeout=2.0) as client:
            r = await client.get(f"{settings.qdrant_url.rstrip('/')}/readyz")
            qdrant_ok = r.status_code == 200
    except Exception:  # noqa: BLE001
        qdrant_ok = None

    llm_ok: bool | None = None
    try:
        import httpx

        async with httpx.AsyncClient(timeout=2.0) as client:
            r = await client.get(
                f"{settings.llm_base_url.rstrip('/')}/models",
                headers={"Authorization": f"Bearer {settings.llm_api_key}"},
            )
            llm_ok = r.status_code == 200
    except Exception:  # noqa: BLE001
        llm_ok = None

    status = "ok" if db_ok else "degraded"
    response.status_code = 200 if db_ok else 503
    return {
        "status": status,
        "service": "traceforge-ai",
        "version": settings.app_version,
        "environment": settings.environment,
        "checks": {
            "postgres": "up" if db_ok else "down",
            "qdrant": None if qdrant_ok is None else ("up" if qdrant_ok else "down"),
            "llm": None if llm_ok is None else ("up" if llm_ok else "down"),
        },
        "telemetry_simulated": settings.telemetry_simulated,
        "data_source": settings.data_source_label,
    }


@router.get("/ready")
async def ready() -> JSONResponse:
    """Readiness: only ready when Postgres is reachable (hard dependency)."""
    db_ok = await ping_db()
    return JSONResponse(
        status_code=200 if db_ok else 503,
        content={"ready": db_ok, "postgres": "up" if db_ok else "down"},
    )


@router.get("/version")
async def version() -> dict:
    return {
        "service": "traceforge-ai",
        "version": settings.app_version,
        "environment": settings.environment,
        "llm_model": settings.llm_model,
        "embedding_backend": settings.embedding_backend,
    }


@router.get("/limits")
async def limits() -> dict:
    """Expose configured rate limits so clients can back off intelligently."""
    enforce(ai_limiter, _RequestShim(), "limits")  # type: ignore[arg-type]
    return {
        "auth": {
            "max": settings.rate_limit_auth_max,
            "window_sec": settings.rate_limit_auth_window_sec,
        },
        "ai": {"max": settings.rate_limit_ai_max, "window_sec": settings.rate_limit_ai_window_sec},
    }


class _RequestShim:
    """Minimal stand-in so /limits still consumes from the AI bucket."""

    headers: dict = {}
    client = None

    async def __call__(self):  # pragma: no cover - never called
        return self
