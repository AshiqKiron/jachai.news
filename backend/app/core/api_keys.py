"""Constant-time checks for ingest and admin API keys."""

from __future__ import annotations

import hmac


def configured_api_key(expected: str | None) -> str:
    return (expected or "").strip()


def api_key_matches(provided: str | None, expected: str) -> bool:
    if not provided or not expected:
        return False
    return hmac.compare_digest(provided.strip(), expected)
