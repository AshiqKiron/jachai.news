import logging
import ssl
from collections.abc import AsyncGenerator
from pathlib import Path

import certifi
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Session
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.core.database_url import TlsMode, tls_mode_for, uses_transaction_pooler

logger = logging.getLogger(__name__)

_SUPABASE_ROOT_CA = Path(__file__).resolve().parent / "certs" / "supabase-root-2021.pem"
_CONNECT_TIMEOUT_SECONDS = 10
_STATEMENT_TIMEOUT = "180s"


def _verified_ssl_context() -> ssl.SSLContext:
    ctx = ssl.create_default_context(cafile=certifi.where())
    ctx.load_verify_locations(cafile=str(_SUPABASE_ROOT_CA))
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    return ctx


def _local_insecure_ssl_context() -> ssl.SSLContext:
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


def _create_engine():
    target = settings.database_target
    tls = tls_mode_for(target, ssl_insecure=settings.database_ssl_insecure)
    transaction_pool = uses_transaction_pooler(target, settings.database_pool_mode)
    connect_args: dict[str, object] = {
        "timeout": _CONNECT_TIMEOUT_SECONDS,
        "server_settings": {"statement_timeout": _STATEMENT_TIMEOUT},
    }
    if transaction_pool:
        # Supavisor transaction mode cannot reuse named prepared statements.
        connect_args["statement_cache_size"] = 0
    if tls is TlsMode.VERIFY:
        if settings.database_ssl_insecure and target.is_local:
            connect_args["ssl"] = _local_insecure_ssl_context()
        else:
            connect_args["ssl"] = _verified_ssl_context()
    elif not target.is_local:
        raise RuntimeError("Remote database connections require verified TLS")

    if transaction_pool:
        return create_async_engine(
            target.url,
            echo=False,
            poolclass=NullPool,
            connect_args=connect_args,
        )

    pool_size = settings.database_pool_size
    max_overflow = settings.database_max_overflow
    if not target.is_local:
        # Direct Supabase sessions are scarce. The transaction pooler is the production path.
        pool_size = min(pool_size, 3)
        max_overflow = min(max_overflow, 2)
        logger.warning(
            "Database host %s is remote but DATABASE_POOL_MODE is not pgbouncer. "
            "Use the transaction pooler (port 6543) so this process does not hold direct sessions.",
            target.host,
        )
    return create_async_engine(
        target.url,
        echo=False,
        pool_pre_ping=True,
        pool_size=pool_size,
        max_overflow=max_overflow,
        pool_recycle=settings.database_pool_recycle_seconds,
        connect_args=connect_args,
    )


engine = _create_engine()
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


@event.listens_for(Session, "after_begin")
def _pin_search_path(session: Session, transaction: object, connection: object) -> None:
    """Keep every transaction on public (+ Supabase extensions). SET LOCAL does not leak across pooler clients."""
    del session, transaction
    connection.exec_driver_sql("SET LOCAL search_path TO public, extensions")  # type: ignore[attr-defined]


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        yield session
