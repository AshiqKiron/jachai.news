"""Celery worker entry points for RSS ingestion (decoupled from the API process)."""

import asyncio
import logging
from datetime import datetime, timezone

from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(name="app.workers.ingest_tasks.run_rss_ingest_task")
def run_rss_ingest_task(trigger: str = "manual") -> dict[str, object]:
    return asyncio.run(_run_rss_ingest(trigger))


@celery_app.task(name="app.workers.ingest_tasks.scheduled_ingest_tick")
def scheduled_ingest_tick() -> dict[str, object]:
    return asyncio.run(_scheduled_ingest_tick())


async def _scheduled_ingest_tick() -> dict[str, object]:
    from app.core.database import SessionLocal
    from app.services.ingest_schedule import run_scheduled_ingest_if_due

    async with SessionLocal() as session:
        return await run_scheduled_ingest_if_due(session)


def _current_job_id() -> str | None:
    from celery import current_task

    task = current_task
    if task is None:
        return None
    request = getattr(task, "request", None)
    job_id = getattr(request, "id", None)
    if isinstance(job_id, str) and job_id.strip():
        return job_id.strip()
    return None


def _remember_current_job() -> None:
    from app.services.ingest_active_job import remember_active_ingest_job

    job_id = _current_job_id()
    if job_id:
        remember_active_ingest_job(job_id)


def _announce_ingest_started() -> None:
    from celery import current_task

    task = current_task
    if task is None or not getattr(task, "request", None) or not task.request.id:
        return
    try:
        task.update_state(
            state="PROGRESS",
            meta={"current": 0, "total": 0, "source_outcomes": []},
        )
    except Exception:
        logger.warning("Could not publish ingest start", exc_info=True)
    _remember_current_job()


def _ingest_progress_callback(result, done: int, total: int) -> None:
    from celery import current_task

    task = current_task
    if task is None or not getattr(task, "request", None):
        return
    rows = [
        {
            "source_id": row.source_id,
            "name": row.name,
            "status": row.status,
            "articles_created": row.articles_created,
            "error": row.error,
        }
        for row in result.source_outcomes
    ]
    task.update_state(
        state="PROGRESS",
        meta={"current": done, "total": total, "source_outcomes": rows},
    )
    _remember_current_job()


def _alert_channel(trigger: str) -> str:
    if trigger == "automatic":
        return "scheduler"
    if trigger == "cli":
        return "cli"
    return "worker"


async def _run_rss_ingest(trigger: str = "manual") -> dict[str, object]:
    from app.core.database import SessionLocal
    from app.services.ingest_active_job import clear_active_ingest_job
    from app.services.ingest_response import ingest_response_from_result
    from app.services.ingest_runs import record_ingest_failure, record_ingest_success
    from app.services.ops_alerts import notify_ingest_failed, notify_ingest_finished, notify_ingest_started
    from app.services.rss_ingestion import run_rss_ingest

    job_id = _current_job_id()
    _announce_ingest_started()
    started_at = datetime.now(timezone.utc)
    channel = _alert_channel(trigger)
    await notify_ingest_started(channel=channel)
    try:
        async with SessionLocal() as session:
            result = await run_rss_ingest(session, on_source_finished=_ingest_progress_callback)
    except Exception as exc:
        await notify_ingest_failed(exc, channel=channel)
        await record_ingest_failure(trigger=trigger, started_at=started_at, error=exc)
        raise
    else:
        await notify_ingest_finished(result, channel=channel)
        await record_ingest_success(trigger=trigger, started_at=started_at, result=result)
        return ingest_response_from_result(result).model_dump()
    finally:
        finished_id = job_id or _current_job_id()
        if finished_id:
            clear_active_ingest_job(finished_id)
