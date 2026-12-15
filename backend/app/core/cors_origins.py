"""Resolve browser CORS allowlist for the JSON API."""

from __future__ import annotations

import logging
from urllib.parse import urlparse

from app.core.config import Settings

logger = logging.getLogger(__name__)

_LOCAL_HOST_SNIPPETS = ("localhost", "127.0.0.1", "[::1]")


def origin_from_url(raw: str | None) -> str | None:
    if not raw or not raw.strip():
        return None
    text = raw.strip()
    if "://" not in text:
        text = f"https://{text}"
    try:
        parsed = urlparse(text)
    except ValueError:
        return None
    if not parsed.scheme or not parsed.netloc:
        return None
    if parsed.scheme not in {"http", "https"}:
        return None
    return f"{parsed.scheme}://{parsed.netloc}".lower()


def resolve_cors_origins(settings: Settings) -> list[str]:
    merged: set[str] = set()
    for origin in settings.cors_origins:
        cleaned = origin.strip()
        if cleaned and cleaned != "*":
            merged.add(cleaned)

    for optional_url in (settings.site_url, settings.admin_site_url):
        derived = origin_from_url(optional_url)
        if derived:
            merged.add(derived)

    if not merged:
        merged.add("http://localhost:3000")
    return sorted(merged)


def warn_if_cors_misconfigured(settings: Settings, origins: list[str]) -> None:
    if settings.database_target.is_local:
        return

    env = settings.sentry_environment.strip().lower()
    if env in {"development", "dev", "local", "test"}:
        return

    localhost_entries = [origin for origin in origins if any(snippet in origin for snippet in _LOCAL_HOST_SNIPPETS)]
    if localhost_entries:
        logger.warning(
            "CORS allowlist includes local dev origins while the database host is remote: %s. "
            "Set CORS_ORIGINS, SITE_URL, and ADMIN_SITE_URL to your deployed HTTPS origins.",
            localhost_entries,
        )

    site_origin = origin_from_url(settings.site_url)
    if site_origin and site_origin not in origins:
        logger.warning(
            "SITE_URL origin %s is not in the CORS allowlist. Add it via SITE_URL or CORS_ORIGINS.",
            site_origin,
        )

    admin_origin = origin_from_url(settings.admin_site_url)
    if admin_origin and admin_origin not in origins:
        logger.warning(
            "ADMIN_SITE_URL origin %s is not in the CORS allowlist. Add it via ADMIN_SITE_URL or CORS_ORIGINS.",
            admin_origin,
        )

    for origin in origins:
        if origin.startswith("http://") and not any(snippet in origin for snippet in _LOCAL_HOST_SNIPPETS):
            logger.warning("CORS allows non-local HTTP origin in production: %s", origin)