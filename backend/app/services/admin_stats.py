from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql import Select

from app.core.config import settings
from app.models.article import Article
from app.models.cluster import Cluster
from app.models.source import Source
from app.schemas.admin import (
    AdminClusterPreview,
    AdminIngestRunResponse,
    AdminIngestScheduleResponse,
    AdminOverviewResponse,
)
from app.services.admin_sources import list_admin_sources
from app.services.ingest_runs import ingest_run_to_read, list_recent_ingest_runs
from app.services.ingest_schedule import (
    ALLOWED_INGEST_INTERVAL_MINUTES,
    get_ingest_interval_minutes,
    get_ingest_last_scheduled_at,
    ingest_scheduler_active,
)


def recent_cluster_overview_statement(limit: int = 12) -> Select:
    """Count articles for the newest clusters only, not for the whole table."""
    recent = (
        select(Cluster.id)
        .order_by(Cluster.created_at.desc(), Cluster.id.desc())
        .limit(limit)
        .subquery()
    )
    return (
        select(
            Cluster.id,
            Cluster.slug,
            Cluster.title,
            Cluster.created_at,
            func.count(Article.id).label("article_count"),
        )
        .join(recent, recent.c.id == Cluster.id)
        .outerjoin(Article, Article.cluster_id == Cluster.id)
        .group_by(Cluster.id)
        .order_by(Cluster.created_at.desc(), Cluster.id.desc())
    )


async def get_admin_overview(session: AsyncSession) -> AdminOverviewResponse:
    articles_total = await session.scalar(select(func.count()).select_from(Article)) or 0
    clusters_total = await session.scalar(select(func.count()).select_from(Cluster)) or 0
    sources_total = await session.scalar(select(func.count()).select_from(Source)) or 0
    rumors_total = (
        await session.scalar(select(func.count()).select_from(Article).where(Article.is_rumor.is_(True)))
        or 0
    )
    latest_article_at = await session.scalar(select(func.max(Article.published_at)))
    latest_cluster_at = await session.scalar(select(func.max(Cluster.created_at)))

    sources = await list_admin_sources(session)

    cluster_rows = await session.execute(recent_cluster_overview_statement())
    recent_clusters = [
        AdminClusterPreview(
            id=row.id,
            slug=row.slug,
            title=row.title,
            created_at=row.created_at,
            article_count=row.article_count or 0,
        )
        for row in cluster_rows
    ]

    interval_minutes = await get_ingest_interval_minutes(session)
    last_scheduled_at = await get_ingest_last_scheduled_at(session)
    recent_runs = [
        AdminIngestRunResponse.model_validate(ingest_run_to_read(row))
        for row in await list_recent_ingest_runs(session)
    ]

    return AdminOverviewResponse(
        articles_total=articles_total,
        clusters_total=clusters_total,
        sources_total=sources_total,
        rumors_total=rumors_total,
        latest_article_at=latest_article_at,
        latest_cluster_at=latest_cluster_at,
        sources=sources,
        recent_clusters=recent_clusters,
        ai_provider=settings.ai_provider,
        ingest_key_configured=bool(settings.ingest_api_key),
        groq_configured=bool(settings.groq_api_key),
        gemini_configured=bool(settings.gemini_api_key),
        ingest_schedule=AdminIngestScheduleResponse(
            interval_minutes=interval_minutes,
            allowed_intervals_minutes=list(ALLOWED_INGEST_INTERVAL_MINUTES),
            scheduler_enabled=ingest_scheduler_active(),
            last_scheduled_at=last_scheduled_at,
        ),
        recent_ingest_runs=recent_runs,
    )
