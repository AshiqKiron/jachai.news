"""Celery worker entry points for RSS ingestion (decoupled from the API process)."""

import asyncio

from app.workers.celery_app import celery_app


@celery_app.task(name="app.workers.ingest_tasks.run_rss_ingest_task")
def run_rss_ingest_task() -> dict[str, object]:
    return asyncio.run(_run_rss_ingest())


@celery_app.task(name="app.workers.ingest_tasks.scheduled_ingest_tick")
def scheduled_ingest_tick() -> dict[str, object]:
    return asyncio.run(_scheduled_ingest_tick())


async def _scheduled_ingest_tick() -> dict[str, object]:
    from app.core.database import SessionLocal
    from app.services.ingest_schedule import run_scheduled_ingest_if_due

    async with SessionLocal() as session:
        return await run_scheduled_ingest_if_due(session)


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


async def _run_rss_ingest() -> dict[str, object]:
    from app.core.database import SessionLocal
    from app.services.ingest_response import ingest_response_from_result
    from app.services.ops_alerts import notify_ingest_failed, notify_ingest_finished, notify_ingest_started
    from app.services.rss_ingestion import run_rss_ingest

    await notify_ingest_started(channel="worker")
    try:
        async with SessionLocal() as session:
            result = await run_rss_ingest(session, on_source_finished=_ingest_progress_callback)
    except Exception as exc:
        await notify_ingest_failed(exc, channel="worker")
        raise

    await notify_ingest_finished(result, channel="worker")
    return ingest_response_from_result(result).model_dump()
