from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.database_url import AsyncDatabaseUrl, parse_async_database_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "khatinews.com API"
    api_v1_prefix: str = "/api/v1"
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/shorup"
    # Use a PgBouncer / Supavisor transaction-pool URL in production (port 6543 on Supabase).
    database_pooler_url: str | None = None
    # local = SQLAlchemy pool; pgbouncer = NullPool (pooler owns connections)
    database_pool_mode: str = "local"
    # Local TLS debug only. Refused when the database host is not local.
    database_ssl_insecure: bool = False
    database_pool_size: int = 5
    database_max_overflow: int = 10
    database_pool_recycle_seconds: int = 1800

    cors_origins: list[str] = ["http://localhost:3000"]
    # Merged into CORS allowlist (origins only) — e.g. https://khatinews.com
    site_url: str | None = None
    admin_site_url: str | None = None
    # Comma-free JSON list in env, e.g. TRUSTED_HOSTS='["api.khatinews.com","localhost"]' — empty disables host check
    trusted_hosts: list[str] = []
    # Expose /docs and OpenAPI schema (defaults on when SENTRY_ENVIRONMENT is development/local)
    api_expose_docs: bool | None = None
    api_max_body_bytes: int = 2 * 1024 * 1024
    api_key_min_length: int = 24

    gemini_api_key: str | None = None
    groq_api_key: str | None = None
    ai_provider: str = "groq"  # groq | gemini

    rss_fetch_timeout_seconds: float = 15.0

    # Optional — require X-Ingest-Key header on POST /api/v1/ingest
    ingest_api_key: str | None = None

    # Optional — require X-Admin-Key on GET /api/v1/admin/*
    admin_api_key: str | None = None

    # Monitoring (optional — all no-ops when unset)
    sentry_dsn: str | None = None
    sentry_environment: str = "development"
    sentry_traces_sample_rate: float = 0.0

    # Healthchecks.io ping URL for RSS ingest cron (e.g. https://hc-ping.com/<uuid>)
    healthchecks_ingest_url: str | None = None

    telegram_bot_token: str | None = None
    telegram_chat_id: str | None = None
    telegram_notify_ingest_success: bool = True
    telegram_alert_on_sentry_error: bool = True

    # Rate limiting + Celery broker (Redis recommended in production; in-memory fallback when unset)
    redis_url: str | None = None
    # Queue RSS ingest via Celery when Redis is configured (keeps API stateless under load)
    ingest_async_enabled: bool = True
    # Default RSS pull interval when app_settings row is missing (admin can override in UI)
    ingest_interval_minutes_default: int = 1440
    # Celery beat tick enqueues ingest when interval elapsed (requires REDIS_URL)
    ingest_scheduler_enabled: bool = True

    # Celery beat — HEAD recent article URLs for taken-down vault (requires REDIS_URL)
    availability_scheduler_enabled: bool = True
    availability_check_interval_seconds: float = 900.0
    availability_check_batch_size: int = 40
    availability_stale_hours: int = 6
    availability_lookback_days: int = 14

    # Object storage for exports, dossiers, screenshots (optional)
    object_storage_backend: str = "none"  # none | supabase
    object_storage_bucket: str = "shorup-assets"
    object_storage_public_base_url: str | None = None
    rate_limit_enabled: bool = True
    rate_limit_default_per_minute: int = 120
    rate_limit_verify_anon_per_hour: int = 5
    rate_limit_verify_auth_per_hour: int = 30
    rate_limit_verify_pro_per_hour: int = 200
    rate_limit_ingest_per_hour: int = 20
    rate_limit_admin_per_hour: int = 60

    # Optional — validate Supabase JWT for auth-tier limits and Pro entitlement lookup
    supabase_url: str | None = None
    supabase_jwt_secret: str | None = None
    supabase_service_role_key: str | None = None

    semantic_cache_min_similarity: float = 0.92
    verification_job_ttl_seconds: int = 86_400


    @property
    def database_target(self) -> AsyncDatabaseUrl:
        raw = (self.database_pooler_url or "").strip() or self.database_url
        return parse_async_database_url(raw)

    @property
    def resolved_database_url(self) -> str:
        return self.database_target.url

    @property
    def ingest_uses_queue(self) -> bool:
        return bool(self.ingest_async_enabled and self.redis_url)

    @property
    def expose_openapi(self) -> bool:
        if self.api_expose_docs is not None:
            return self.api_expose_docs
        env = self.sentry_environment.strip().lower()
        return env in {"development", "dev", "local", "test"}


settings = Settings()
