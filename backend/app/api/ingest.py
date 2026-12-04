import asyncio

from fastapi import APIRouter, Header, HTTPException, status
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DBAPIError, SQLAlchemyError

from app.core.config import settings
from app.core.rate_limit import redis_unreachable
from app.core.database import SessionLocal
from app.schemas.ingest import IngestAcceptedResponse, IngestJobStatusResponse, IngestResponse
from app.services.ingest_queue import enqueue_rss_ingest, get_ingest_job_status
from app.services.ops_alerts import notify_ingest_failed, notify_ingest_finished
from app.services.ingest_response import ingest_response_from_result
from app.services.rss_ingestion import run_rss_ingest

router = APIRouter()
_ingest_lock = asyncio.Lock()


def _check_ingest_key(x_ingest_key: str | None) -> None:
    if settings.ingest_api_key and x_ingest_key != settings.ingest_api_key:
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
            task = enqueue_rss_ingest()
        except Exception as exc:
            if not redis_unreachable(exc):
                raise
        else:
            body = IngestAcceptedResponse(job_id=task.id)
            return JSONResponse(status_code=status.HTTP_202_ACCEPTED, content=body.model_dump())

    try:
        async with _ingest_lock:
            async with SessionLocal() as db:
                try:
                    result = await run_rss_ingest(db)
                except SQLAlchemyError as exc:
                    await db.rollback()
                    raise exc
    except DBAPIError as exc:
        await notify_ingest_failed(exc, channel="api")
        detail = "Database timed out during ingest. Try again or run ingest via Celery worker."
        if "statement timeout" in str(exc).lower():
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=detail) from exc
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except SQLAlchemyError as exc:
        await notify_ingest_failed(exc, channel="api")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database error during ingest. Partial pulls may have saved; try again.",
        ) from exc
    except Exception as exc:
        await notify_ingest_failed(exc, channel="api")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc)[:500] or "Ingest failed unexpectedly.",
        ) from exc

    await notify_ingest_finished(result, channel="api")
    return ingest_response_from_result(result)


@router.get("/jobs/{job_id}", response_model=IngestJobStatusResponse)
async def get_rss_ingest_job(
    job_id: str,
    x_ingest_key: str | None = Header(default=None, alias="X-Ingest-Key"),
) -> IngestJobStatusResponse:
    _check_ingest_key(x_ingest_key)
    if not settings.redis_url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Ingest job status requires REDIS_URL (Celery result backend).",
        )
    return get_ingest_job_status(job_id)
