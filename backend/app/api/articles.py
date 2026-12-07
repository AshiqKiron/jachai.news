from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.source import Source
from app.schemas.article import ArticleListResponse, ArticleRead
from app.services.public_reads import limit_public_read, list_public_articles

router = APIRouter()


@router.get("", response_model=ArticleListResponse)
async def list_articles(
    db: AsyncSession = Depends(get_db),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    source_id: int | None = Query(None, ge=1),
) -> ArticleListResponse:
    if source_id is not None:
        exists = await db.scalar(select(Source.id).where(Source.id == source_id, Source.disabled.is_(False)))
        if exists is None:
            raise HTTPException(status_code=404, detail="Source not found.")

    await limit_public_read(db)
    rows, total = await list_public_articles(db, limit=limit, offset=offset, source_id=source_id)
    return ArticleListResponse(items=[ArticleRead.model_validate(row) for row in rows], total=total)
