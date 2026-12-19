"""Public site reads that stay on an index as the article table grows."""

from __future__ import annotations

import time
from collections import defaultdict
from datetime import timezone

from sqlalchemy import Integer, bindparam, column, func, select, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager, defer, joinedload, load_only, raiseload
from sqlalchemy.orm.attributes import set_committed_value
from sqlalchemy.sql import Select

from app.models.article import Article
from app.models.article_title import ArticleTitle
from app.models.cluster import Cluster
from app.models.source import Source

# One story draws from a few dozen outlets. The cap stops a runaway cluster
# from pulling the rest of the table into the home feed or a story page.
PUBLIC_LIST_ARTICLE_CAP = 80
PUBLIC_DETAIL_ARTICLE_CAP = 200
PUBLIC_STATEMENT_TIMEOUT = "5s"
_COUNT_TTL_SECONDS = 15.0


class TotalCountCache:
    """Exact totals for load-more, reused briefly so each page view skips COUNT(*)."""

    def __init__(self, ttl_seconds: float = _COUNT_TTL_SECONDS) -> None:
        self.ttl_seconds = ttl_seconds
        self._stored: dict[str, tuple[float, int]] = {}

    def get(self, key: str, now: float | None = None) -> int | None:
        hit = self._stored.get(key)
        if hit is None:
            return None
        stored_at, total = hit
        clock = time.monotonic() if now is None else now
        if clock - stored_at >= self.ttl_seconds:
            return None
        return total

    def store(self, key: str, total: int, now: float | None = None) -> None:
        clock = time.monotonic() if now is None else now
        self._stored[key] = (clock, total)

    def clear(self) -> None:
        self._stored.clear()


public_count_cache = TotalCountCache()


def article_newest_first_key(article: Article) -> tuple[bool, float, int]:
    published = article.published_at
    if published is None:
        return (True, 0.0, -article.id)
    if published.tzinfo is None:
        published = published.replace(tzinfo=timezone.utc)
    return (False, -published.timestamp(), -article.id)


def _public_article_column_options() -> tuple[object, ...]:
    return (
        defer(Article.body_text),
        defer(Article.ingest_feed_url),
        defer(Article.social_preview_title),
        defer(Article.social_preview_description),
        defer(Article.social_preview_image_url),
        defer(Article.social_preview_captured_at),
        raiseload(Article.titles),
        raiseload(Article.excerpts),
    )


def public_article_read_options() -> tuple[object, ...]:
    """Skip columns the public JSON never returns, and skip unused relationships."""
    return (
        *_public_article_column_options(),
        raiseload(Article.source),
        raiseload(Article.cluster),
    )


def public_article_feed_list_options() -> tuple[object, ...]:
    """Article browse feed: source + cluster labels for coverage UI without loading cluster bodies."""
    return (
        *_public_article_column_options(),
        joinedload(Article.source).load_only(Source.name, Source.bias_score),
        joinedload(Article.cluster).load_only(Cluster.slug, Cluster.category, Cluster.category_bn),
    )


def cluster_page_statement(limit: int, offset: int) -> Select[tuple[Cluster]]:
    return (
        select(Cluster)
        .options(raiseload(Cluster.articles))
        .order_by(Cluster.created_at.desc(), Cluster.id.desc())
        .offset(offset)
        .limit(limit)
    )


def _article_filters(
    source_id: int | None,
    disabled_source_ids: list[int],
) -> list[object]:
    if source_id is not None:
        return [Article.source_id == source_id]
    if disabled_source_ids:
        return [Article.source_id.not_in(disabled_source_ids)]
    return []


def article_list_statement(
    *,
    limit: int,
    offset: int,
    source_id: int | None = None,
    disabled_source_ids: list[int] | None = None,
) -> Select[tuple[Article]]:
    stmt = select(Article).options(*public_article_feed_list_options())
    filters = _article_filters(source_id, disabled_source_ids or [])
    if filters:
        stmt = stmt.where(*filters)
    return (
        stmt.order_by(Article.published_at.desc().nulls_last(), Article.id.desc())
        .offset(offset)
        .limit(limit)
    )


def article_count_statement(
    *,
    source_id: int | None = None,
    disabled_source_ids: list[int] | None = None,
) -> Select[tuple[int]]:
    stmt = select(func.count()).select_from(Article)
    filters = _article_filters(source_id, disabled_source_ids or [])
    if filters:
        stmt = stmt.where(*filters)
    return stmt


def rumor_list_statement(limit: int, offset: int) -> Select[tuple[Article]]:
    return (
        select(Article)
        .options(*public_article_read_options())
        .where(Article.is_rumor.is_(True))
        .order_by(Article.published_at.desc().nulls_last(), Article.id.desc())
        .offset(offset)
        .limit(limit)
    )


def capped_cluster_articles_statement(cluster_ids: list[int], cap: int) -> Select[tuple[Article]]:
    """Newest `cap` articles per cluster, via an index range scan that stops early."""
    picked = (
        text(
            "SELECT picked.id AS id "
            "FROM unnest(:cluster_ids) AS cluster_ids(cluster_id) "
            "JOIN LATERAL ("
            "SELECT articles.id FROM articles "
            "WHERE articles.cluster_id = cluster_ids.cluster_id "
            "ORDER BY articles.published_at DESC NULLS LAST, articles.id DESC "
            "LIMIT :article_cap"
            ") AS picked ON true"
        )
        .bindparams(
            bindparam("cluster_ids", value=cluster_ids, type_=ARRAY(Integer())),
            bindparam("article_cap", value=cap, type_=Integer()),
        )
        .columns(column("id", Integer))
        .subquery("picked_articles")
    )
    return (
        select(Article)
        .join(picked, picked.c.id == Article.id)
        .join(Source, Source.id == Article.source_id)
        .options(
            contains_eager(Article.source).load_only(
                Source.id,
                Source.name,
                Source.bias_score,
                Source.owner_name,
                Source.owner_url,
                Source.parent_name,
                Source.parent_url,
            ),
            defer(Article.body_text),
            defer(Article.ingest_feed_url),
            raiseload(Article.titles),
            raiseload(Article.excerpts),
            raiseload(Article.cluster),
        )
    )


def article_titles_statement(article_ids: list[int]) -> Select[tuple[ArticleTitle]]:
    return (
        select(ArticleTitle)
        .where(ArticleTitle.article_id.in_(article_ids))
        .options(
            load_only(
                ArticleTitle.id,
                ArticleTitle.article_id,
                ArticleTitle.title,
                ArticleTitle.created_at,
            )
        )
    )


async def limit_public_read(session: AsyncSession) -> None:
    """Keep a bad public plan from holding a connection until the pooler's 180s cap."""
    await session.execute(text(f"SET LOCAL statement_timeout TO '{PUBLIC_STATEMENT_TIMEOUT}'"))


async def cached_total(session: AsyncSession, key: str, stmt: Select[tuple[int]]) -> int:
    cached = public_count_cache.get(key)
    if cached is not None:
        return cached
    total = int(await session.scalar(stmt) or 0)
    public_count_cache.store(key, total)
    return total


async def attach_public_articles(
    session: AsyncSession,
    clusters: list[Cluster],
    *,
    cap: int,
) -> None:
    for cluster in clusters:
        set_committed_value(cluster, "articles", [])
    cluster_ids = [cluster.id for cluster in clusters]
    if not cluster_ids:
        return

    loaded = list(
        (await session.scalars(capped_cluster_articles_statement(cluster_ids, cap))).unique().all()
    )
    if not loaded:
        return

    titles_by_article: dict[int, list[ArticleTitle]] = defaultdict(list)
    title_rows = await session.scalars(article_titles_statement([row.id for row in loaded]))
    for title in title_rows:
        titles_by_article[title.article_id].append(title)

    grouped: dict[int, list[Article]] = defaultdict(list)
    for article in loaded:
        set_committed_value(article, "titles", titles_by_article.get(article.id, []))
        set_committed_value(article, "excerpts", [])
        if article.cluster_id is not None:
            grouped[article.cluster_id].append(article)

    for cluster in clusters:
        articles = grouped.get(cluster.id, [])
        articles.sort(key=article_newest_first_key)
        set_committed_value(cluster, "articles", articles)


async def list_public_clusters(
    session: AsyncSession,
    *,
    limit: int,
    offset: int,
) -> tuple[list[Cluster], int]:
    total = await cached_total(session, "clusters", select(func.count()).select_from(Cluster))
    clusters = list(await session.scalars(cluster_page_statement(limit, offset)))
    await attach_public_articles(session, clusters, cap=PUBLIC_LIST_ARTICLE_CAP)
    return clusters, total


async def get_public_cluster(session: AsyncSession, slug: str) -> Cluster | None:
    cluster = await session.scalar(
        select(Cluster).options(raiseload(Cluster.articles)).where(Cluster.slug == slug)
    )
    if cluster is None:
        return None
    await attach_public_articles(session, [cluster], cap=PUBLIC_DETAIL_ARTICLE_CAP)
    return cluster


def _article_count_key(source_id: int | None, disabled_source_ids: list[int]) -> str:
    if source_id is not None:
        return f"articles:source:{source_id}"
    disabled = ",".join(str(source_id) for source_id in sorted(disabled_source_ids))
    return f"articles:disabled:{disabled}"


async def list_public_articles(
    session: AsyncSession,
    *,
    limit: int,
    offset: int,
    source_id: int | None = None,
) -> tuple[list[Article], int]:
    disabled_source_ids: list[int] = []
    if source_id is None:
        disabled_source_ids = list(
            await session.scalars(select(Source.id).where(Source.disabled.is_(True)))
        )
    total = await cached_total(
        session,
        _article_count_key(source_id, disabled_source_ids),
        article_count_statement(source_id=source_id, disabled_source_ids=disabled_source_ids),
    )
    rows = list(
        await session.scalars(
            article_list_statement(
                limit=limit,
                offset=offset,
                source_id=source_id,
                disabled_source_ids=disabled_source_ids,
            )
        )
    )
    return rows, total


async def list_public_rumors(
    session: AsyncSession,
    *,
    limit: int,
    offset: int,
) -> tuple[list[Article], int]:
    total = await cached_total(
        session,
        "rumors",
        select(func.count()).select_from(Article).where(Article.is_rumor.is_(True)),
    )
    rows = list(await session.scalars(rumor_list_statement(limit, offset)))
    return rows, total
