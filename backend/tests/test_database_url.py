import hashlib
import ssl
from pathlib import Path

import pytest

from app.core.api_keys import api_key_matches, configured_api_key
from app.core.database_url import (
    parse_async_database_url,
    public_exception_text,
    redact_secrets,
    tls_mode_for,
    uses_transaction_pooler,
    TlsMode,
    normalize_async_database_url,
)

_SUPABASE_ROOT_SHA256 = "807025ad50d4ed219d2c9c7d299c004f824eb00cf7f65afef607d07b72e6cafa"


def test_normalizes_postgresql_scheme() -> None:
    url = "postgresql://user:pass@host:6543/postgres"
    assert normalize_async_database_url(url) == "postgresql+asyncpg://user:pass@host:6543/postgres"


def test_leaves_asyncpg_unchanged() -> None:
    url = "postgresql+asyncpg://localhost/shorup"
    assert normalize_async_database_url(url) == url


def test_rejects_unknown_database_url_query_params() -> None:
    with pytest.raises(ValueError, match="Unsupported query parameter"):
        parse_async_database_url(
            "postgresql://user:pass@localhost:5432/shorup?sslmode=require&options=-c%20default_transaction_read_only%3Doff"
        )


def test_strips_sslmode_and_marks_pooler_remote() -> None:
    parsed = parse_async_database_url(
        "postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require"
    )
    assert parsed.ssl_mode == "require"
    assert parsed.port == 6543
    assert parsed.is_local is False
    assert "sslmode" not in parsed.url
    assert parsed.url.startswith("postgresql+asyncpg://")


def test_local_hosts_skip_tls() -> None:
    for host in ("localhost", "127.0.0.1", "postgres"):
        parsed = parse_async_database_url(f"postgresql://postgres:postgres@{host}:5432/shorup")
        assert parsed.is_local
        assert tls_mode_for(parsed, ssl_insecure=False) is TlsMode.OFF


def test_remote_disable_and_insecure_flag_are_refused() -> None:
    parsed = parse_async_database_url(
        "postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=disable"
    )
    with pytest.raises(ValueError, match="sslmode=disable"):
        tls_mode_for(parsed, ssl_insecure=False)
    remote = parse_async_database_url(
        "postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:6543/postgres"
    )
    with pytest.raises(ValueError, match="DATABASE_SSL_INSECURE"):
        tls_mode_for(remote, ssl_insecure=True)
    assert tls_mode_for(remote, ssl_insecure=False) is TlsMode.VERIFY


def test_supabase_transaction_pooler_detected_without_explicit_mode() -> None:
    parsed = parse_async_database_url(
        "postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:6543/postgres"
    )
    assert uses_transaction_pooler(parsed, "local") is True
    local = parse_async_database_url("postgresql://postgres:postgres@postgres:5432/shorup")
    assert uses_transaction_pooler(local, "local") is False
    assert uses_transaction_pooler(local, "pgbouncer") is True


def test_redact_secrets_strips_url_userinfo() -> None:
    raw = "could not connect to postgresql+asyncpg://postgres:s3cret@db.example:5432/postgres"
    redacted = redact_secrets(raw)
    assert "s3cret" not in redacted
    assert "postgresql+asyncpg://***@" in redacted


def test_public_exception_text_strips_database_password() -> None:
    text = public_exception_text(
        RuntimeError("could not connect to postgresql+asyncpg://postgres:s3cret@db.example:5432/postgres")
    )
    assert "s3cret" not in text
    assert "postgresql+asyncpg://***@" in text


def test_api_key_match_is_exact() -> None:
    assert configured_api_key("  ") == ""
    assert api_key_matches("abc", "abc") is True
    assert api_key_matches("abc", "abd") is False
    assert api_key_matches(None, "abc") is False


def test_supabase_root_ca_fingerprint() -> None:
    pem_path = Path(__file__).resolve().parents[1] / "app" / "core" / "certs" / "supabase-root-2021.pem"
    pem = pem_path.read_text(encoding="utf-8")
    digest = hashlib.sha256(ssl.PEM_cert_to_DER_cert(pem)).hexdigest()
    assert digest == _SUPABASE_ROOT_SHA256
    ctx = ssl.create_default_context()
    ctx.load_verify_locations(cafile=str(pem_path))
