from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api import api_router
import app.models  # noqa: F401 — register ORM tables before create_all
from app.core.api_keys import configured_api_key, warn_if_weak_remote_api_keys
from app.core.config import settings
from app.core.cors_origins import resolve_cors_origins, warn_if_cors_misconfigured
from app.core.database import Base, SessionLocal, engine
from app.core.rate_limit import close_rate_limit_redis
from app.core.sentry_init import init_sentry
from app.services.db_extensions import apply_sql_migrations
from app.services.rss_ingestion import ensure_sources_seeded
from app.middleware.docs_guard import DocsGuardMiddleware
from app.middleware.rate_limit_middleware import RateLimitMiddleware
from app.middleware.request_size_limit import RequestSizeLimitMiddleware
from app.middleware.security_headers import SecurityHeadersMiddleware

logger = logging.getLogger(__name__)

init_sentry()


def _reject_wildcard_cors() -> None:
    if any(origin.strip() == "*" for origin in settings.cors_origins):
        raise RuntimeError("CORS_ORIGINS must list explicit origins. A wildcard is not allowed.")


def _warn_if_remote_api_keys_missing() -> None:
    if settings.database_target.is_local:
        return
    if not configured_api_key(settings.admin_api_key):
        logger.warning("ADMIN_API_KEY is unset. Admin routes are closed because the database host is remote.")
    if not configured_api_key(settings.ingest_api_key):
        logger.warning("INGEST_API_KEY is unset. Ingest routes are closed because the database host is remote.")


_reject_wildcard_cors()


@asynccontextmanager
async def lifespan(_: FastAPI):
    warn_if_weak_remote_api_keys()
    _warn_if_remote_api_keys_missing()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await apply_sql_migrations(engine)
    async with SessionLocal() as session:
        await ensure_sources_seeded(session)
        await session.commit()
    yield
    await close_rate_limit_redis()


_docs_url = "/docs" if settings.expose_openapi else None
_redoc_url = "/redoc" if settings.expose_openapi else None
_openapi_url = "/openapi.json" if settings.expose_openapi else None

app = FastAPI(
    title=settings.app_name,
    lifespan=lifespan,
    docs_url=_docs_url,
    redoc_url=_redoc_url,
    openapi_url=_openapi_url,
)

def _browser_origins() -> list[str]:
    origins = resolve_cors_origins(settings)
    warn_if_cors_misconfigured(settings, origins)
    return origins


app.add_middleware(RateLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_browser_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    # Admin/ingest keys are server-to-server only — never from browser CORS preflights.
    allow_headers=["Authorization", "Content-Type", "Accept"],
)
_trusted = [host.strip() for host in settings.trusted_hosts if host and host.strip()]
if _trusted:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=_trusted)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestSizeLimitMiddleware)
app.add_middleware(DocsGuardMiddleware)

app.include_router(api_router, prefix=settings.api_v1_prefix)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
