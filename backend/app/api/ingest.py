import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Header, HTTPException, status
from fastapi.responses import JSONResponse, Response
from sqlalchemy.exc import DBAPIError, SQLAlchemyError

from app.core.api_keys import api_key_matches, configured_api_key
from app.core.config import settings
from app.core.database_url import redact_secrets
from app.core.rate_limit import redis_unreachable
from app.core.database import SessionLocal
from app.schemas.ingest import IngestAcceptedResponse, IngestJobStatusResponse, IngestResponse
from app.services.ingest_live import (
    INLINE_INGEST_JOB_ID,
    begin_inline_ingest,
    finish_inline_ingest,
    inline_ingest_status,
    note_inline_ingest_progress,
    publish_inline_ingest_error,
    publish_inline_ingest_success,
)
from app.services.ingest_queue import enqueue_rss_ingest, get_active_ingest_job_status, get_ingest_job_status
from app.services.ops_alerts import notify_ingest_failed, notify_ingest_finished
from app.services.ingest_response import ingest_response_from_result
from app.services.rss_ingestion import run_rss_ingest

router = APIRouter()
_ingest_lock = asyncio.Lock()


async def _record_inline_failure(started_at: datetime, error: BaseException) -> None:
    from app.services.ingest_runs import record_ingest_failure

    await record_ingest_failure(trigger="manual", started_at=started_at, error=error)


async def _run_inline_ingest(*, started_at: datetime) -> None:
    """Pull feeds in-process; progress via inline_ingest_status / GET /ingest/jobs/inline."""
    try:
        async with SessionLocal() as db:
            try:
                result = await run_rss_ingest(db, on_source_finished=note_inline_ingest_progress)
            except SQLAlchemyError as exc:
                await db.rollback()
                raise exc
    except DBAPIError as exc:
        await notify_ingest_failed(exc, channel="api")
        await _record_inline_failure(started_at, exc)
        detail = "Database timed out during ingest. Try again or run ingest via Celery worker."
        if "statement timeout" not in str(exc).lower():
            detail = "Database error during ingest. Try again."
        publish_inline_ingest_error(detail)
        return
    except SQLAlchemyError as exc:
        await notify_ingest_failed(exc, channel="api")
        await _record_inline_failure(started_at, exc)
        publish_inline_ingest_error("Database error during ingest. Partial pulls may have saved; try again.")
        return
    except Exception as exc:
        await notify_ingest_failed(exc, channel="api")
        await _record_inline_failure(started_at, exc)
        detail = redact_secrets(str(exc))[:500] or "Ingest failed unexpectedly."
        publish_inline_ingest_error(detail)
        return

    await notify_ingest_finished(result, channel="api")
    from app.services.ingest_runs import record_ingest_success

    await record_ingest_success(trigger="manual", started_at=started_at, result=result)
    body = ingest_response_from_result(result)
    publish_inline_ingest_success(body)


async def _inline_ingest_task(started_at: datetime) -> None:
    try:
        await _run_inline_ingest(started_at=started_at)
    finally:
        _ingest_lock.release()
        finish_inline_ingest()


def _check_ingest_key(x_ingest_key: str | None) -> None:
    secret = configured_api_key(settings.ingest_api_key)
    remote = not settings.database_target.is_local
    if not secret:
        if remote:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid ingest key")
        return
    if not api_key_matches(x_ingest_key, secret):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid ingest key")


@router.post("", response_model=IngestResponse, responses={202: {"model": IngestAcceptedResponse}})
async def trigger_rss_ingest(
    x_ingest_key: str | None = Header(default=None, alias="X-Ingest-Key"),
):
    _check_ingest_key(x_ingest_key)

    if _ingest_lock.locked():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ingest is already running. Wait for it to finish, then try again.",
        )

    if settings.ingest_uses_queue:
        try:
            task = enqueue_rss_ingest(trigger="manual")
        except Exception as exc:
            if not redis_unreachable(exc):
                raise
        else:
            body = IngestAcceptedResponse(job_id=task.id)
            return JSONResponse(status_code=status.HTTP_202_ACCEPTED, content=body.model_dump())

    await _ingest_lock.acquire()
    started_at = datetime.now(timezone.utc)
    begin_inline_ingest()
    asyncio.create_task(_inline_ingest_task(started_at))
    body = IngestAcceptedResponse(job_id=INLINE_INGEST_JOB_ID)
    return JSONResponse(status_code=status.HTTP_202_ACCEPTED, content=body.model_dump())


@router.get(
    "/jobs/current",
    response_model=IngestJobStatusResponse,
    responses={204: {"description": "No ingest is queued or running"}},
)
async def get_current_rss_ingest_job(
    x_ingest_key: str | None = Header(default=None, alias="X-Ingest-Key"),
) -> IngestJobStatusResponse | Response:
    _check_ingest_key(x_ingest_key)
    active = inline_ingest_status() or get_active_ingest_job_status()
    if active is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    return active


@router.get("/jobs/{job_id}", response_model=IngestJobStatusResponse)
async def get_rss_ingest_job(
    job_id: str,
    x_ingest_key: str | None = Header(default=None, alias="X-Ingest-Key"),
) -> IngestJobStatusResponse:
    _check_ingest_key(x_ingest_key)
    cleaned = job_id.strip()
    if cleaned == INLINE_INGEST_JOB_ID:
        active = inline_ingest_status()
        if active is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ingest job not found.")
        return active
    if not settings.redis_url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Ingest job status requires REDIS_URL (Celery result backend).",
        )
    return get_ingest_job_status(cleaned)
