"""Persist and list full RSS ingest runs for the admin history table."""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database_url import public_exception_text, redact_secrets
from app.models.ingest_run import IngestRun
from app.services.rss_ingestion import IngestResult

logger = logging.getLogger(__name__)

INGEST_RUN_KEEP = 100
_ERROR_LIMIT = 800
_TRIGGERS = frozenset({"automatic", "manual", "cli"})
_STATUSES = frozenset({"success", "partial", "failed"})


def normalize_ingest_trigger(trigger: str) -> str:
    return trigger if trigger in _TRIGGERS else "manual"


def classify_ingest_run(result: IngestResult) -> str:
    """success: every live feed responded. partial: some failed. failed: every live feed failed."""
    failed_rows = [row for row in result.source_outcomes if row.status == "failed"]
    pullable = [row for row in result.source_outcomes if row.status != "skipped"]
    if pullable and len(failed_rows) == len(pullable):
        return "failed"
    if failed_rows or result.errors:
        return "partial"
    return "success"


def ingest_failure_note(result: IngestResult) -> str | None:
    messages: list[str] = []
    for row in result.source_outcomes:
        if row.status != "failed":
            continue
        detail = (row.error or "").strip()
        messages.append(f"{row.name}: {detail}" if detail else row.name)
    if not messages and result.errors:
        messages.extend(result.errors)
    if not messages:
        return None
    shown = messages[:6]
    note = "; ".join(shown)
    if len(messages) > len(shown):
        note = f"{note} (+{len(messages) - len(shown)} more)"
    return redact_secrets(note)[:_ERROR_LIMIT]


def sources_failed_count(result: IngestResult) -> int:
    return sum(1 for row in result.source_outcomes if row.status == "failed")


def ingest_run_to_read(row: IngestRun) -> dict[str, object]:
    status = row.status if row.status in _STATUSES else "failed"
    trigger = row.trigger if row.trigger in _TRIGGERS else "manual"
    return {
        "id": row.id,
        "started_at": row.started_at,
        "finished_at": row.finished_at,
        "status": status,
        "trigger": trigger,
        "sources_processed": row.sources_processed,
        "sources_failed": row.sources_failed,
        "articles_fetched": row.articles_fetched,
        "articles_created": row.articles_created,
        "articles_skipped_duplicate": row.articles_skipped_duplicate,
        "clusters_created": row.clusters_created,
        "feeds_not_modified": row.feeds_not_modified,
        "error": row.error,
    }


async def list_recent_ingest_runs(session: AsyncSession, limit: int = 25) -> list[IngestRun]:
    capped = min(max(limit, 1), 50)
    rows = await session.scalars(
        select(IngestRun).order_by(IngestRun.finished_at.desc(), IngestRun.id.desc()).limit(capped)
    )
    return list(rows.all())


async def record_ingest_success(*, trigger: str, started_at: datetime, result: IngestResult) -> None:
    await _save_run(
        trigger=normalize_ingest_trigger(trigger),
        started_at=started_at,
        status=classify_ingest_run(result),
        sources_processed=result.sources_processed,
        sources_failed=sources_failed_count(result),
        articles_fetched=result.articles_fetched,
        articles_created=result.articles_created,
        articles_skipped_duplicate=result.articles_skipped_duplicate,
        clusters_created=result.clusters_created,
        feeds_not_modified=result.feeds_not_modified,
        error=ingest_failure_note(result),
    )


async def record_ingest_failure(*, trigger: str, started_at: datetime, error: BaseException) -> None:
    message = public_exception_text(error, limit=_ERROR_LIMIT)
    await _save_run(
        trigger=normalize_ingest_trigger(trigger),
        started_at=started_at,
        status="failed",
        sources_processed=0,
        sources_failed=0,
        articles_fetched=0,
        articles_created=0,
        articles_skipped_duplicate=0,
        clusters_created=0,
        feeds_not_modified=0,
        error=message[:_ERROR_LIMIT],
    )


async def _save_run(
    *,
    trigger: str,
    started_at: datetime,
    status: str,
    sources_processed: int,
    sources_failed: int,
    articles_fetched: int,
    articles_created: int,
    articles_skipped_duplicate: int,
    clusters_created: int,
    feeds_not_modified: int,
    error: str | None,
) -> None:
    finished_at = datetime.now(timezone.utc)
    started = started_at if started_at.tzinfo is not None else started_at.replace(tzinfo=timezone.utc)
    if started > finished_at:
        started = finished_at
    try:
        from app.core.database import SessionLocal

        async with SessionLocal() as session:
            session.add(
                IngestRun(
                    started_at=started,
                    finished_at=finished_at,
                    status=status,
                    trigger=trigger,
                    sources_processed=sources_processed,
                    sources_failed=sources_failed,
                    articles_fetched=articles_fetched,
                    articles_created=articles_created,
                    articles_skipped_duplicate=articles_skipped_duplicate,
                    clusters_created=clusters_created,
                    feeds_not_modified=feeds_not_modified,
                    error=error,
                )
            )
            await session.flush()
            stale_ids = list(
                (
                    await session.scalars(
                        select(IngestRun.id)
                        .order_by(IngestRun.finished_at.desc(), IngestRun.id.desc())
                        .offset(INGEST_RUN_KEEP)
                    )
                ).all()
            )
            if stale_ids:
                await session.execute(delete(IngestRun).where(IngestRun.id.in_(stale_ids)))
            await session.commit()
    except Exception:
        logger.exception("Could not save ingest run")
