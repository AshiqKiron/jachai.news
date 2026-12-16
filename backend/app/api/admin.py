from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Header, HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.api_keys import api_key_matches, configured_api_key
from app.core.config import settings
from app.core.database import get_db
from app.schemas.admin import (
    AdminIngestRunResponse,
    AdminIngestScheduleResponse,
    AdminIngestScheduleUpdate,
    AdminOverviewResponse,
    AdminSourceCreate,
    AdminSourceStat,
    AdminSourceUpdate,
)
from app.schemas.ingest import IngestResponse
from app.services.admin_stats import get_admin_overview
from app.services.ingest_runs import ingest_run_to_read, list_recent_ingest_runs, record_ingest_success
from app.services.admin_sources import create_admin_source, list_admin_sources, remove_admin_source, update_admin_source
from app.services.feed_file_import import import_feed_file_for_source
from app.services.ingest_response import ingest_response_from_result
from app.services.rss_ingestion import IngestResult, run_rss_ingest_for_source
from app.models.source import Source
from app.services.ingest_schedule import (
    ALLOWED_INGEST_INTERVAL_MINUTES,
    get_ingest_interval_minutes,
    get_ingest_last_scheduled_at,
    ingest_scheduler_active,
    set_ingest_interval_minutes,
)

router = APIRouter()


async def _record_admin_source_pull(*, started_at: datetime, result: IngestResult) -> None:
    """Single-source RSS pull or file import — show in admin Recent fetches like a full manual run."""
    await record_ingest_success(trigger="manual", started_at=started_at, result=result)


def _require_admin_key(x_admin_key: str | None) -> None:
    secret = configured_api_key(settings.admin_api_key)
    remote = not settings.database_target.is_local
    if not secret:
        if remote:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid admin key")
        return
    if not api_key_matches(x_admin_key, secret):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid admin key")


async def _ingest_schedule_response(session: AsyncSession) -> AdminIngestScheduleResponse:
    return AdminIngestScheduleResponse(
        interval_minutes=await get_ingest_interval_minutes(session),
        allowed_intervals_minutes=list(ALLOWED_INGEST_INTERVAL_MINUTES),
        scheduler_enabled=ingest_scheduler_active(),
        last_scheduled_at=await get_ingest_last_scheduled_at(session),
    )


@router.get("/overview", response_model=AdminOverviewResponse)
async def admin_overview(
    db: AsyncSession = Depends(get_db),
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> AdminOverviewResponse:
    _require_admin_key(x_admin_key)
    return await get_admin_overview(db)


@router.get("/ingest-runs", response_model=list[AdminIngestRunResponse])
async def admin_list_ingest_runs(
    db: AsyncSession = Depends(get_db),
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> list[AdminIngestRunResponse]:
    _require_admin_key(x_admin_key)
    return [
        AdminIngestRunResponse.model_validate(ingest_run_to_read(row))
        for row in await list_recent_ingest_runs(db)
    ]


@router.get("/ingest-schedule", response_model=AdminIngestScheduleResponse)
async def admin_get_ingest_schedule(
    db: AsyncSession = Depends(get_db),
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> AdminIngestScheduleResponse:
    _require_admin_key(x_admin_key)
    return await _ingest_schedule_response(db)


@router.patch("/ingest-schedule", response_model=AdminIngestScheduleResponse)
async def admin_update_ingest_schedule(
    payload: AdminIngestScheduleUpdate,
    db: AsyncSession = Depends(get_db),
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> AdminIngestScheduleResponse:
    _require_admin_key(x_admin_key)
    try:
        await set_ingest_interval_minutes(db, payload.interval_minutes)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    await db.commit()
    return await _ingest_schedule_response(db)


@router.get("/sources", response_model=list[AdminSourceStat])
async def admin_list_sources(
    db: AsyncSession = Depends(get_db),
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> list[AdminSourceStat]:
    _require_admin_key(x_admin_key)
    return await list_admin_sources(db)


@router.post("/sources", response_model=AdminSourceStat, status_code=status.HTTP_201_CREATED)
async def admin_create_source(
    payload: AdminSourceCreate,
    db: AsyncSession = Depends(get_db),
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> AdminSourceStat:
    _require_admin_key(x_admin_key)
    return await create_admin_source(db, payload)


@router.patch("/sources/{source_id}", response_model=AdminSourceStat)
async def admin_update_source(
    source_id: int,
    payload: AdminSourceUpdate,
    db: AsyncSession = Depends(get_db),
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> AdminSourceStat:
    _require_admin_key(x_admin_key)
    return await update_admin_source(db, source_id, payload)


@router.delete("/sources/{source_id}", response_model=AdminSourceStat)
async def admin_remove_source(
    source_id: int,
    db: AsyncSession = Depends(get_db),
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> AdminSourceStat:
    _require_admin_key(x_admin_key)
    return await remove_admin_source(db, source_id)


@router.post("/sources/{source_id}/ingest", response_model=IngestResponse)
async def admin_ingest_source(
    source_id: int,
    db: AsyncSession = Depends(get_db),
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> IngestResponse:
    _require_admin_key(x_admin_key)
    started_at = datetime.now(timezone.utc)
    try:
        result = await run_rss_ingest_for_source(db, source_id)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    await _record_admin_source_pull(started_at=started_at, result=result)
    return ingest_response_from_result(result)


@router.post("/sources/{source_id}/import", response_model=IngestResponse)
async def admin_import_source_file(
    source_id: int,
    db: AsyncSession = Depends(get_db),
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
    file: UploadFile = File(...),
) -> IngestResponse:
    _require_admin_key(x_admin_key)
    source = await db.get(Source, source_id)
    if source is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found.")
    if source.disabled:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Source is disabled.")

    raw = await file.read()
    filename = file.filename or "upload.json"
    started_at = datetime.now(timezone.utc)
    try:
        result = await import_feed_file_for_source(db, source, raw, filename)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    await db.commit()
    await _record_admin_source_pull(started_at=started_at, result=result)
    return ingest_response_from_result(result)
