"""Normalize Postgres URLs from Supabase dashboard copies for SQLAlchemy asyncpg."""

from __future__ import annotations

import re
from dataclasses import dataclass
from enum import Enum
from urllib.parse import parse_qsl, urlsplit, urlunsplit

_LOCAL_HOSTS = frozenset(
    {
        "localhost",
        "127.0.0.1",
        "::1",
        "postgres",
        "host.docker.internal",
    }
)
_SSL_MODES = frozenset({"disable", "allow", "prefer", "require", "verify-ca", "verify-full"})
_ALLOWED_DATABASE_URL_QUERY_KEYS = frozenset({"sslmode"})
_USERINFO_RE = re.compile(r"(?i)([a-z][a-z0-9+.-]*://)[^/\s:@]+:[^@\s/]+@")


class TlsMode(Enum):
    OFF = "off"
    VERIFY = "verify"


@dataclass(frozen=True)
class AsyncDatabaseUrl:
    url: str
    host: str
    port: int
    ssl_mode: str | None

    @property
    def is_local(self) -> bool:
        return self.host.lower().strip("[]") in _LOCAL_HOSTS


def parse_async_database_url(url: str) -> AsyncDatabaseUrl:
    """Accept postgresql:// or postgres:// and return a postgresql+asyncpg:// URL.

    libpq query params such as sslmode are not valid for asyncpg, so they are
    removed from the URL and sslmode is returned separately.
    """
    cleaned = url.strip()
    parts = urlsplit(cleaned)
    ssl_mode: str | None = None
    if parts.query:
        for key, value in parse_qsl(parts.query, keep_blank_values=True):
            key_lower = key.lower()
            if key_lower not in _ALLOWED_DATABASE_URL_QUERY_KEYS:
                raise ValueError(
                    f"Unsupported query parameter in database URL: {key!r}. "
                    "Only sslmode is accepted; use DATABASE_POOL_MODE for pooler settings."
                )
            if key_lower == "sslmode" and value.lower() in _SSL_MODES:
                ssl_mode = value.lower()
        cleaned = urlunsplit((parts.scheme, parts.netloc, parts.path, "", parts.fragment))
    if cleaned.startswith("postgresql+asyncpg://"):
        async_url = cleaned
    elif cleaned.startswith("postgresql://"):
        async_url = "postgresql+asyncpg://" + cleaned[len("postgresql://") :]
    elif cleaned.startswith("postgres://"):
        async_url = "postgresql+asyncpg://" + cleaned[len("postgres://") :]
    else:
        async_url = cleaned
    host = parts.hostname or ""
    port = parts.port or 5432
    return AsyncDatabaseUrl(url=async_url, host=host, port=port, ssl_mode=ssl_mode)


def normalize_async_database_url(url: str) -> str:
    return parse_async_database_url(url).url


def tls_mode_for(target: AsyncDatabaseUrl, *, ssl_insecure: bool) -> TlsMode:
    """Remote databases always use verified TLS. Plaintext is local-only."""
    if not target.is_local and ssl_insecure:
        raise ValueError(
            "DATABASE_SSL_INSECURE cannot disable certificate checks for a remote database. "
            "Supabase connections verify the pinned Supabase root CA plus the public CA bundle."
        )
    if target.ssl_mode == "disable":
        if not target.is_local:
            raise ValueError("sslmode=disable is not allowed for a remote database")
        return TlsMode.OFF
    if target.is_local and target.ssl_mode not in {"require", "verify-ca", "verify-full"}:
        return TlsMode.OFF
    return TlsMode.VERIFY


def uses_transaction_pooler(target: AsyncDatabaseUrl, pool_mode: str) -> bool:
    """Transaction-mode poolers reject server-side prepared statements."""
    if pool_mode.strip().lower() == "pgbouncer":
        return True
    host = target.host.lower()
    return target.port == 6543 and (
        host.endswith(".pooler.supabase.com") or host.endswith(".pooler.supabase.co")
    )


def redact_secrets(value: str) -> str:
    """Remove userinfo (user:password@) from URLs before logs or client errors."""
    return _USERINFO_RE.sub(r"\1***@", value)


def public_exception_text(error: BaseException, *, limit: int = 500) -> str:
    """Exception text safe to store or return. Database URLs lose their password."""
    message = redact_secrets(str(error).strip()) or type(error).__name__
    return message[:limit]
