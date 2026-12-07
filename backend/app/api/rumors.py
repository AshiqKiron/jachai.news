from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.article import ArticleListResponse, ArticleRead
from app.services.public_reads import limit_public_read, list_public_rumors

router = APIRouter()


@router.get("", response_model=ArticleListResponse)
async def list_rumors(
    db: AsyncSession = Depends(get_db),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> ArticleListResponse:
    await limit_public_read(db)
    rows, total = await list_public_rumors(db, limit=limit, offset=offset)
    return ArticleListResponse(items=[ArticleRead.model_validate(row) for row in rows], total=total)
