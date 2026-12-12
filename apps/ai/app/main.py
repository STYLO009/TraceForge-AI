"""TraceForge AI — FastAPI entrypoint.

Run locally:  uvicorn app.main:app --reload --port 8000
"""

import logging
import uuid
from contextlib import asynccontextmanager
from time import monotonic

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api import routes_health, routes_llm
from app.core.config import settings
from app.core.errors import register_error_handlers

logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("traceforge.ai")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: validate config, warm DB pool. Shutdown: dispose pools."""
    from app.db.session import dispose_engine, get_engine

    get_engine()  # create pool eagerly so first request is fast
    logger.info(
        "traceforge-ai started env=%s llm=%s embedding=%s simulated=%s",
        settings.environment,
        settings.llm_base_url,
        settings.embedding_backend,
        settings.telemetry_simulated,
    )
    # Phase 3+ starts the telemetry simulator when SIMULATOR_ENABLED=true
    sim_task = None
    if settings.simulator_enabled:
        try:
            from app.telemetry.simulator import start_simulator

            sim_task = await start_simulator()
        except ImportError:
            logger.warning("telemetry simulator not available yet (Phase 3)")
    yield
    if sim_task is not None:
        try:
            from app.telemetry.simulator import stop_simulator

            await stop_simulator(sim_task)
        except Exception:  # noqa: BLE001
            logger.exception("failed to stop simulator cleanly")
    await dispose_engine()
    logger.info("traceforge-ai shutdown complete")


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Autonomous incident intelligence: anomaly detection, agentic root-cause "
            "investigation, explainable ML and hybrid RAG with citations."
        ),
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url="/redoc",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.app_url] if not settings.debug else [settings.app_url, "http://localhost:3001"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request.state.request_id = request.headers.get("x-request-id", uuid.uuid4().hex[:12])
        start = monotonic()
        response = await call_next(request)
        duration_ms = (monotonic() - start) * 1000
        response.headers["X-Request-Id"] = request.state.request_id
        response.headers["X-Response-Time-Ms"] = f"{duration_ms:.1f}"
        # Never cache AI/agent responses
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    register_error_handlers(app)
    app.include_router(routes_health.router)
    app.include_router(routes_llm.router, prefix="/api/v1", tags=["llm"])

    # Phase routers (added incrementally):
    # telemetry · detect · agents · rag · xai · whatif · reports · models · copilot
    try:
        from app.api import (  # noqa: F401
            routes_agents,
            routes_copilot,
            routes_detect,
            routes_models,
            routes_rag,
            routes_reports,
            routes_telemetry,
            routes_whatif,
            routes_xai,
        )

        app.include_router(routes_telemetry.router, prefix="/api/v1", tags=["telemetry"])
        app.include_router(routes_detect.router, prefix="/api/v1", tags=["detect"])
        app.include_router(routes_agents.router, prefix="/api/v1", tags=["agents"])
        app.include_router(routes_rag.router, prefix="/api/v1", tags=["rag"])
        app.include_router(routes_xai.router, prefix="/api/v1", tags=["xai"])
        app.include_router(routes_whatif.router, prefix="/api/v1", tags=["whatif"])
        app.include_router(routes_reports.router, prefix="/api/v1", tags=["reports"])
        app.include_router(routes_models.router, prefix="/api/v1", tags=["models"])
        app.include_router(routes_copilot.router, prefix="/api/v1", tags=["copilot"])
    except ImportError:
        logger.info("phase routers not yet registered (incremental build)")

    return app


app = create_app()
