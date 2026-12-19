from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.source import Source
from app.models.article import Article
from app.schemas.article import ArticleFeedListResponse, ArticleFeedRead, ArticleRead
from app.services.public_reads import limit_public_read, list_public_articles

router = APIRouter()


def article_to_feed_read(article: Article) -> ArticleFeedRead:
    base = ArticleRead.model_validate(article)
    source = article.source
    cluster = article.cluster
    return ArticleFeedRead(
        **base.model_dump(),
        source_name=source.name if source is not None else None,
        bias_score=source.bias_score if source is not None else None,
        cluster_slug=cluster.slug if cluster is not None else None,
        cluster_category=cluster.category if cluster is not None else None,
        cluster_category_bn=cluster.category_bn if cluster is not None else None,
    )


@router.get("", response_model=ArticleFeedListResponse)
async def list_articles(
    db: AsyncSession = Depends(get_db),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    source_id: int | None = Query(None, ge=1),
) -> ArticleFeedListResponse:
    if source_id is not None:
        exists = await db.scalar(select(Source.id).where(Source.id == source_id, Source.disabled.is_(False)))
        if exists is None:
            raise HTTPException(status_code=404, detail="Source not found.")

    await limit_public_read(db)
    rows, total = await list_public_articles(db, limit=limit, offset=offset, source_id=source_id)
    return ArticleFeedListResponse(items=[article_to_feed_read(row) for row in rows], total=total)
