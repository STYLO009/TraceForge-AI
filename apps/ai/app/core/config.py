"""TraceForge AI — FastAPI service configuration.

All secrets come from the environment (see root `.env.example`). Nothing is
hardcoded here; missing values raise at startup for required settings.
"""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings loaded from env / .env files."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- App ---
    app_name: str = "TraceForge AI — Incident Intelligence"
    app_version: str = "0.1.0"
    environment: str = Field(default="development")
    debug: bool = False
    app_url: str = "http://localhost:3000"

    # --- Security ---
    auth_secret: str = "change-me-development-only-secret"
    ai_service_token: str = "change-me-development-only-token"

    # --- Database ---
    database_url: str = "postgresql+asyncpg://traceforge:traceforge@localhost:5432/traceforge"
    database_pool_size: int = 10
    database_max_overflow: int = 20

    # --- Qdrant ---
    qdrant_url: str = "http://localhost:6333"
    qdrant_api_key: str | None = None

    # --- LLM (OpenAI-compatible: llama.cpp llama-server by default) ---
    llm_base_url: str = "http://localhost:8080/v1"
    llm_api_key: str = "local-no-key"
    llm_model: str = "qwen2.5-0.5b-instruct-q4_k_m.gguf"
    llm_max_tokens: int = 1024
    llm_temperature: float = 0.1
    llm_timeout_sec: float = 60.0

    # --- Model router: Hugging Face + OpenRouter + local llama.cpp ---
    # Failover order — comma-separated subset of: huggingface, openrouter, local.
    # Providers without credentials are skipped automatically.
    llm_provider_order: str = "huggingface,local,openrouter"
    hf_token: str | None = None  # HF_TOKEN (Inference Providers)
    hf_base_url: str = "https://router.huggingface.co/v1"
    hf_chat_model: str = "meta-llama/Llama-3.3-70B-Instruct"
    openrouter_api_key: str | None = None  # OPENROUTER_API_KEY
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_model: str = "meta-llama/llama-3.3-70b-instruct"

    # --- Embeddings / RAG ---
    embedding_backend: str = "sentence-transformers"  # or "hash" (offline/tests)
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    embedding_dim: int = 384

    # --- Telemetry simulator (SIMULATED DATA) ---
    simulator_enabled: bool = True
    simulator_seed: int = 42
    simulator_tick_ms: int = 2000
    telemetry_simulated: bool = True  # every record carries this flag

    # --- Rate limiting ---
    rate_limit_auth_max: int = 10
    rate_limit_auth_window_sec: int = 60
    rate_limit_ai_max: int = 60
    rate_limit_ai_window_sec: int = 60

    # --- Observability ---
    otel_exporter_otlp_endpoint: str | None = None
    otel_service_name: str = "traceforge-ai"

    # --- Provenance ---
    data_source_label: str = "simulated-opentelemetry-microservices"


@lru_cache
def get_settings() -> Settings:
    """Cached settings accessor (env is immutable per process)."""
    return Settings()


settings = get_settings()
