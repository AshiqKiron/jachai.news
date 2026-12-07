"""Progress for an RSS pull running inside the API process.

A queued Celery job has an id in Redis. A pull that runs in this process only
holds the in-process lock, which a refreshed admin page cannot see. This snapshot
is what GET /ingest/jobs/current returns for that case.
"""

from __future__ import annotations

import time

from app.schemas.ingest import IngestJobStatusResponse, IngestResponse, IngestSourceOutcome

INLINE_INGEST_JOB_ID = "inline"
_RESULT_HOLD_SECONDS = 30.0


class _LiveIngest:
    running: bool = False
    current: int = 0
    total: int = 0
    outcomes: list[IngestSourceOutcome]


_live = _LiveIngest()
_live.outcomes = []
_pending: IngestJobStatusResponse | None = None
_pending_at: float = 0.0


def begin_inline_ingest() -> None:
    global _pending
    _pending = None
    _live.running = True
    _live.current = 0
    _live.total = 0
    _live.outcomes = []


def finish_inline_ingest() -> None:
    _live.running = False


def publish_inline_ingest_success(result: IngestResponse) -> None:
    global _pending, _pending_at
    _pending = IngestJobStatusResponse(
        job_id=INLINE_INGEST_JOB_ID,
        status="SUCCESS",
        result=result,
        progress_current=100,
        progress_total=100,
        source_outcomes=list(result.source_outcomes),
    )
    _pending_at = time.monotonic()


def publish_inline_ingest_error(message: str) -> None:
    global _pending, _pending_at
    _pending = IngestJobStatusResponse(
        job_id=INLINE_INGEST_JOB_ID,
        status="FAILURE",
        error=message[:500] or "Ingest failed.",
        source_outcomes=list(_live.outcomes),
    )
    _pending_at = time.monotonic()


def note_inline_ingest_progress(result: object, done: int, total: int) -> None:
    outcomes: list[IngestSourceOutcome] = []
    for row in getattr(result, "source_outcomes", []) or []:
        try:
            outcomes.append(
                IngestSourceOutcome.model_validate(
                    {
                        "source_id": getattr(row, "source_id", None),
                        "name": getattr(row, "name", ""),
                        "status": getattr(row, "status", None),
                        "articles_created": getattr(row, "articles_created", 0) or 0,
                        "error": getattr(row, "error", None),
                    }
                )
            )
        except Exception:
            continue
    _live.running = True
    _live.current = done
    _live.total = total
    _live.outcomes = outcomes


def inline_ingest_status() -> IngestJobStatusResponse | None:
    global _pending
    if _live.running:
        return IngestJobStatusResponse(
            job_id=INLINE_INGEST_JOB_ID,
            status="PROGRESS",
            progress_current=_live.current,
            progress_total=_live.total,
            source_outcomes=list(_live.outcomes),
        )
    if _pending is None:
        return None
    if time.monotonic() - _pending_at > _RESULT_HOLD_SECONDS:
        _pending = None
        return None
    payload = _pending
    _pending = None
    return payload
