"""Constant-time checks for ingest and admin API keys."""

from __future__ import annotations

import hmac
import logging

from app.core.config import settings

logger = logging.getLogger(__name__)


def configured_api_key(expected: str | None) -> str:
    return (expected or "").strip()


def api_key_matches(provided: str | None, expected: str) -> bool:
    if not provided or not expected:
        return False
    return hmac.compare_digest(provided.strip(), expected)


def warn_if_weak_remote_api_keys() -> None:
    """Log when production keys are shorter than the recommended minimum."""
    if settings.database_target.is_local:
        return

    minimum = max(8, settings.api_key_min_length)
    for label, raw in (
        ("ADMIN_API_KEY", settings.admin_api_key),
        ("INGEST_API_KEY", settings.ingest_api_key),
    ):
        secret = configured_api_key(raw)
        if not secret:
            continue
        if len(secret) < minimum:
            logger.warning(
                "%s is %s characters; use at least %s random bytes in production (openssl rand -hex 32).",
                label,
                len(secret),
                minimum,
            )
