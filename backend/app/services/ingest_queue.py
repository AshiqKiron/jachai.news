"""Enqueue RSS ingest jobs on Celery (requires Redis broker)."""

from __future__ import annotations

import logging

from celery.result import AsyncResult

from app.core.config import settings
from app.core.database_url import redact_secrets
from app.schemas.ingest import IngestJobStatusResponse, IngestResponse, IngestSourceOutcome
from app.services.ingest_active_job import (
    clear_active_ingest_job,
    is_terminal_ingest_status,
    read_active_ingest_job_id,
    remember_active_ingest_job,
)
from app.workers.celery_app import celery_app
from app.workers.ingest_tasks import run_rss_ingest_task

logger = logging.getLogger(__name__)

INGEST_TASK_NAME = "app.workers.ingest_tasks.run_rss_ingest_task"
_INSPECT_TIMEOUT_SECONDS = 0.8


def _ingest_job_id_from_snapshot(snapshot: object) -> str | None:
    if not isinstance(snapshot, dict):
        return None
    for tasks in snapshot.values():
        if not isinstance(tasks, list):
            continue
        for task in tasks:
            if not isinstance(task, dict) or task.get("name") != INGEST_TASK_NAME:
                continue
            task_id = task.get("id")
            if isinstance(task_id, str) and task_id.strip():
                return task_id.strip()
    return None


def discover_running_ingest_job_id() -> str | None:
    """Find a pull already on a worker when this process never stored its id."""
    if not settings.redis_url:
        return None
    try:
        inspector = celery_app.control.inspect(timeout=_INSPECT_TIMEOUT_SECONDS)
        job_id = _ingest_job_id_from_snapshot(inspector.active())
    except Exception:
        logger.warning("Could not inspect ingest workers", exc_info=True)
        return None
    if job_id:
        remember_active_ingest_job(job_id)
    return job_id


def enqueue_rss_ingest(*, trigger: str = "manual") -> AsyncResult:
    task = run_rss_ingest_task.apply_async(kwargs={"trigger": trigger}, queue="ingest")
    remember_active_ingest_job(task.id)
    return task


def _parse_source_outcomes(raw: object) -> list[IngestSourceOutcome]:
    if not isinstance(raw, list):
        return []
    outcomes: list[IngestSourceOutcome] = []
    for item in raw:
        if isinstance(item, dict):
            try:
                outcomes.append(IngestSourceOutcome.model_validate(item))
            except Exception:
                continue
    return outcomes


def get_ingest_job_status(task_id: str) -> IngestJobStatusResponse:
    result = AsyncResult(task_id, app=celery_app)
    state = result.state or "PENDING"

    if state == "PROGRESS":
        meta = result.info if isinstance(result.info, dict) else {}
        return IngestJobStatusResponse(
            job_id=task_id,
            status=state,
            progress_current=meta.get("current") if isinstance(meta.get("current"), int) else None,
            progress_total=meta.get("total") if isinstance(meta.get("total"), int) else None,
            source_outcomes=_parse_source_outcomes(meta.get("source_outcomes")),
        )

    if state == "SUCCESS":
        payload = result.result if isinstance(result.result, dict) else {}
        return IngestJobStatusResponse(
            job_id=task_id,
            status=state,
            result=IngestResponse.model_validate(payload),
        )

    if state == "FAILURE":
        raw_error = str(result.result) if result.result is not None else "Ingest task failed."
        error = redact_secrets(raw_error)[:500] or "Ingest task failed."
        return IngestJobStatusResponse(job_id=task_id, status=state, error=error)

    return IngestJobStatusResponse(job_id=task_id, status=state)


def get_active_ingest_job_status() -> IngestJobStatusResponse | None:
    """Status of the queued or running pull, if a refresh should keep showing it."""
    job_id = read_active_ingest_job_id() or discover_running_ingest_job_id()
    if not job_id:
        return None
    try:
        status = get_ingest_job_status(job_id)
    except Exception:
        logger.warning("Could not read active ingest job %s", job_id, exc_info=True)
        return None
    if is_terminal_ingest_status(status.status):
        clear_active_ingest_job(job_id)
        return None
    return status
