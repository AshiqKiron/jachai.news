"""Remember the Celery task id for the RSS pull that is queued or running.

The admin page polls a job id it received from POST /ingest. A refresh drops that
id, so the same id is also stored in Redis until the worker finishes.
"""

from __future__ import annotations

import logging

from app.core.config import settings

logger = logging.getLogger(__name__)

ACTIVE_INGEST_JOB_KEY = "ingest:active_job_id"
ACTIVE_INGEST_JOB_TTL_SECONDS = 30 * 60
_TERMINAL_STATES = frozenset({"SUCCESS", "FAILURE", "REVOKED"})

_redis_client = None


def is_terminal_ingest_status(status: str) -> bool:
    return status in _TERMINAL_STATES


def _sync_redis():
    global _redis_client
    if not settings.redis_url:
        return None
    if _redis_client is None:
        import redis

        _redis_client = redis.Redis.from_url(
            settings.redis_url,
            decode_responses=True,
            socket_connect_timeout=2,
            socket_timeout=2,
        )
    return _redis_client


def remember_active_ingest_job(job_id: str) -> None:
    cleaned = job_id.strip()
    if not cleaned or len(cleaned) > 80:
        return
    client = _sync_redis()
    if client is None:
        return
    try:
        client.set(ACTIVE_INGEST_JOB_KEY, cleaned, ex=ACTIVE_INGEST_JOB_TTL_SECONDS)
    except Exception:
        logger.warning("Could not remember active ingest job %s", cleaned, exc_info=True)


def clear_active_ingest_job(job_id: str) -> None:
    cleaned = job_id.strip()
    if not cleaned:
        return
    client = _sync_redis()
    if client is None:
        return
    try:
        current = client.get(ACTIVE_INGEST_JOB_KEY)
        if current == cleaned:
            client.delete(ACTIVE_INGEST_JOB_KEY)
    except Exception:
        logger.warning("Could not clear active ingest job %s", cleaned, exc_info=True)


def read_active_ingest_job_id() -> str | None:
    client = _sync_redis()
    if client is None:
        return None
    try:
        job_id = client.get(ACTIVE_INGEST_JOB_KEY)
    except Exception:
        logger.warning("Could not read active ingest job", exc_info=True)
        return None
    if not isinstance(job_id, str):
        return None
    cleaned = job_id.strip()
    return cleaned or None
