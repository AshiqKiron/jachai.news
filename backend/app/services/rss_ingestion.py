"""Fetch Bangladesh RSS feeds, persist articles, and assign simple title-based clusters."""

from __future__ import annotations

import hashlib
import logging
import re
import unicodedata
from collections.abc import Callable
from urllib.parse import urlparse
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database_url import public_exception_text
from app.data.bd_sources_seed import BD_SOURCE_SEED
from app.models.article import Article
from app.models.cluster import Cluster
from app.models.feed_pull_cache import FeedPullCache
from app.models.source import Source
from app.services.article_availability import refresh_article_availability
from app.services.article_enrichment import (
    apply_topic_to_cluster,
    assess_rumor_coverage,
    infer_story_topic,
    resolve_article_perspective,
    stamp_rumor_fields,
)
from app.services.article_excerpts import note_article_excerpt
from app.services.article_titles import note_article_title
from app.services.cluster_events import log_cluster_merge
from app.services.feed_polite_fetch import FeedFetchOutcome, FeedJob, fetch_feeds_politely
from app.services.google_news_resolver import fill_lead_image_from_publisher
from app.services.rss_parser import ParsedFeedItem
from app.services.social_preview import load_frozen_preview, page_notes_correction, text_notes_correction
from app.services.source_ingest_mode import source_uses_rss_pull
from app.services.story_match import cross_lingual_score, normalize_article_title, prefer_bangla_title

logger = logging.getLogger(__name__)

CLUSTER_LOOKBACK_HOURS = 72
CLUSTER_SIMILARITY_THRESHOLD = 0.42
_BENGALI_UNICODE_RANGE = range(0x0980, 0x09FF + 1)

# Extra section feeds that belong to the same outlet (keyed by seed source name).
_SEED_ADDITIONAL_FEEDS: dict[str, list[str]] = {
    row["name"]: list(row.get("additional_feed_urls", [])) for row in BD_SOURCE_SEED
}


def feed_urls_for_source(source: Source) -> list[str]:
    """Primary feed plus stored or seed-defined section feeds for the same outlet."""
    urls = [source.feed_url]
    extras = list(source.additional_feed_urls or []) + _SEED_ADDITIONAL_FEEDS.get(source.name, [])
    for extra in extras:
        if extra and extra not in urls:
            urls.append(extra)
    return urls


@dataclass
class IngestSourceOutcomeRow:
    source_id: int
    name: str
    status: str
    articles_created: int = 0
    error: str | None = None


@dataclass
class IngestResult:
    sources_processed: int = 0
    articles_fetched: int = 0
    articles_created: int = 0
    articles_skipped_duplicate: int = 0
    titles_revised: int = 0
    clusters_created: int = 0
    clusters_updated: int = 0
    feeds_not_modified: int = 0
    errors: list[str] = field(default_factory=list)
    source_outcomes: list[IngestSourceOutcomeRow] = field(default_factory=list)


def _is_bengali_slug_char(char: str) -> bool:
    category = unicodedata.category(char)
    if category in ("Mn", "Mc") and ord(char) in _BENGALI_UNICODE_RANGE:
        return True
    return False


def slugify(title: str, max_length: int = 80) -> str:
    """URL slug for cluster rows — keep Bengali syllables intact (Mc marks, not only \\w)."""
    normalized = unicodedata.normalize("NFC", title)
    cleaned = "".join(
        char if (char.isalnum() or char in " -_" or _is_bengali_slug_char(char)) else " "
        for char in normalized
    )
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    words = cleaned.split()
    if not words:
        return "story"

    ascii_only = normalized.encode("ascii", "ignore").decode().strip()
    if ascii_only and not any(ord(word[0]) in _BENGALI_UNICODE_RANGE for word in words if word):
        latin = re.sub(r"[^\w\s-]", " ", ascii_only.lower(), flags=re.ASCII)
        slug = re.sub(r"[\s_]+", "-", latin).strip("-")
        if slug:
            return slug[:max_length].rstrip("-") or "story"

    slug = "-".join(words)
    slug = re.sub(r"-+", "-", slug).strip("-")
    if len(slug) > max_length:
        digest = hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:10]
        prefix = slug[: max_length - 12].rstrip("-")
        slug = f"{prefix}-{digest}" if prefix else f"story-{digest}"
    return slug[:max_length].rstrip("-") or "story"


def title_token_set(title: str) -> set[str]:
    normalized = unicodedata.normalize("NFKC", title).lower()
    cleaned = re.sub(r"[^\w\s]", " ", normalized, flags=re.UNICODE)
    return {token for token in cleaned.split() if len(token) > 1}


def title_similarity(a: str, b: str) -> float:
    tokens_a = title_token_set(a)
    tokens_b = title_token_set(b)
    if not tokens_a or not tokens_b:
        return 0.0
    intersection = len(tokens_a & tokens_b)
    union = len(tokens_a | tokens_b)
    return intersection / union if union else 0.0


def headline_match_score(a: str, b: str) -> float:
    """Same-language wording overlap, or a shared place/topic across Bangla and English."""
    return max(title_similarity(a, b), cross_lingual_score(a, b))


def _apply_seed_ownership(source: Source, row: dict) -> None:
    source.owner_name = row.get("owner_name")
    source.owner_url = row.get("owner_url")
    source.parent_name = row.get("parent_name")
    source.parent_url = row.get("parent_url")


async def _stamp_ownership_aliases(session: AsyncSession, row: dict) -> None:
    """Copy publisher fields onto duplicate rows for the same outlet."""
    if not row.get("owner_name"):
        return
    aliases = (
        await session.scalars(
            select(Source).where(
                Source.name != row["name"],
                or_(
                    func.lower(Source.name) == row["name"].lower(),
                    Source.feed_url == row["feed_url"],
                    func.lower(Source.name).like(row["name"].lower() + " %"),
                    func.lower(Source.name).like(row["name"].lower() + "(%"),
                ),
            )
        )
    ).all()
    for alias in aliases:
        _apply_seed_ownership(alias, row)


def _homepage_from_row(row: dict) -> str | None:
    raw = row.get("homepage_url")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()[:2048]
    parsed = urlparse(row.get("feed_url", ""))
    if parsed.scheme and parsed.netloc:
        return f"{parsed.scheme}://{parsed.netloc}/"
    return row.get("owner_url")


def _apply_seed_fields(source: Source, row: dict) -> None:
    _apply_seed_ownership(source, row)
    extras = row.get("additional_feed_urls") or []
    if isinstance(extras, list) and extras:
        merged = list(source.additional_feed_urls or [])
        for url in extras:
            if url and url not in merged:
                merged.append(url)
        source.additional_feed_urls = merged
    homepage = _homepage_from_row(row)
    if homepage and not source.homepage_url:
        source.homepage_url = homepage
    if row.get("language") and not source.language:
        source.language = str(row["language"])[:8]
    if row.get("factuality") and not source.factuality:
        source.factuality = str(row["factuality"])[:32]


async def ensure_sources_seeded(session: AsyncSession) -> None:
    for row in BD_SOURCE_SEED:
        existing = await session.scalar(select(Source).where(Source.name == row["name"]))
        if existing is None:
            session.add(
                Source(
                    name=row["name"],
                    feed_url=row["feed_url"],
                    bias_score=row.get("bias_score"),
                    ingest_mode=row.get("ingest_mode", "rss"),
                    owner_name=row.get("owner_name"),
                    owner_url=row.get("owner_url"),
                    parent_name=row.get("parent_name"),
                    parent_url=row.get("parent_url"),
                    homepage_url=_homepage_from_row(row),
                    additional_feed_urls=list(row.get("additional_feed_urls") or []),
                    language=str(row.get("language") or "bn")[:8],
                    factuality=row.get("factuality"),
                )
            )
        else:
            if not existing.disabled:
                existing.feed_url = row["feed_url"]
                existing.bias_score = row.get("bias_score")
            _apply_seed_fields(existing, row)
        await _stamp_ownership_aliases(session, row)


async def unique_cluster_slug(session: AsyncSession, base_title: str) -> str:
    base = slugify(base_title)
    candidate = base
    suffix = 2
    while await session.scalar(select(Cluster.id).where(Cluster.slug == candidate)):
        if suffix > 50:
            digest = hashlib.sha256(f"{base_title}:{suffix}".encode("utf-8")).hexdigest()[:10]
            candidate = f"{base[:60].rstrip('-')}-{digest}"
            if not await session.scalar(select(Cluster.id).where(Cluster.slug == candidate)):
                return candidate
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


_MATCH_CLUSTER_LIMIT = 200
_MATCH_ARTICLE_LIMIT = 400
_URL_LOOKUP_CHUNK = 400
_FEED_URL_MAX = 2048


@dataclass
class ClusterMatchIndex:
    """One snapshot of recent headlines, reused for every new item in a pull."""

    clusters: list[tuple[int, str]]
    articles: list[tuple[int, str]]
    objects: dict[int, Cluster] = field(default_factory=dict)

    def match_id(self, title: str) -> int | None:
        best_id: int | None = None
        best_score = CLUSTER_SIMILARITY_THRESHOLD
        for cluster_id, cluster_title in self.clusters:
            score = headline_match_score(title, cluster_title)
            if score > best_score:
                best_score = score
                best_id = cluster_id
        for cluster_id, article_title in self.articles:
            score = headline_match_score(title, article_title)
            if score > best_score:
                best_score = score
                best_id = cluster_id
        return best_id

    async def resolve(self, session: AsyncSession, title: str) -> Cluster | None:
        cluster_id = self.match_id(title)
        if cluster_id is None:
            return None
        cached = self.objects.get(cluster_id)
        if cached is not None:
            return cached
        cluster = await session.get(Cluster, cluster_id)
        if cluster is not None:
            self.objects[cluster_id] = cluster
        return cluster

    def remember_cluster(self, cluster: Cluster) -> None:
        self.objects[cluster.id] = cluster
        updated: list[tuple[int, str]] = []
        found = False
        for cluster_id, title in self.clusters:
            if cluster_id == cluster.id:
                updated.append((cluster_id, cluster.title))
                found = True
            else:
                updated.append((cluster_id, title))
        if not found:
            updated.append((cluster.id, cluster.title))
        self.clusters = updated

    def remember_article(self, cluster_id: int, title: str) -> None:
        self.articles.append((cluster_id, title))


async def load_cluster_match_index(session: AsyncSession, since: datetime) -> ClusterMatchIndex:
    cluster_rows = (
        await session.execute(
            select(Cluster.id, Cluster.title)
            .where(Cluster.created_at >= since)
            .order_by(Cluster.created_at.desc())
            .limit(_MATCH_CLUSTER_LIMIT)
        )
    ).all()
    article_rows = (
        await session.execute(
            select(Article.cluster_id, Article.title)
            .join(Cluster, Article.cluster_id == Cluster.id)
            .where(Cluster.created_at >= since)
            .order_by(Article.published_at.desc().nulls_last(), Article.id.desc())
            .limit(_MATCH_ARTICLE_LIMIT)
        )
    ).all()
    return ClusterMatchIndex(
        clusters=[(cluster_id, title) for cluster_id, title in cluster_rows],
        articles=[
            (cluster_id, title) for cluster_id, title in article_rows if cluster_id is not None
        ],
    )


async def find_matching_cluster(
    session: AsyncSession,
    title: str,
    *,
    since: datetime,
) -> Cluster | None:
    """Match against one loaded snapshot of recent cluster and article headlines."""
    index = await load_cluster_match_index(session, since)
    return await index.resolve(session, title)


def _clusters_share_story(left: Cluster, right: Cluster) -> bool:
    for left_article in left.articles:
        for right_article in right.articles:
            if headline_match_score(left_article.title, right_article.title) > CLUSTER_SIMILARITY_THRESHOLD:
                return True
    return False


async def merge_cross_language_clusters(session: AsyncSession, since: datetime) -> None:
    """Join recent clusters that title wording split by language. Keep the older slug."""
    rows = (
        await session.execute(
            select(Cluster)
            .options(selectinload(Cluster.articles))
            .where(Cluster.created_at >= since)
            .order_by(Cluster.created_at.asc())
            .execution_options(populate_existing=True)
        )
    ).scalars().unique().all()
    clusters = list(rows)
    if not clusters:
        return

    parent = {cluster.id: cluster.id for cluster in clusters}

    def find(cluster_id: int) -> int:
        while parent[cluster_id] != cluster_id:
            parent[cluster_id] = parent[parent[cluster_id]]
            cluster_id = parent[cluster_id]
        return cluster_id

    def union(left_id: int, right_id: int) -> None:
        left_root = find(left_id)
        right_root = find(right_id)
        if left_root != right_root:
            parent[right_root] = left_root

    for index, left in enumerate(clusters):
        if not left.articles:
            continue
        for right in clusters[index + 1 :]:
            if not right.articles or find(left.id) == find(right.id):
                continue
            if _clusters_share_story(left, right):
                union(left.id, right.id)

    grouped: dict[int, list[Cluster]] = {}
    for cluster in clusters:
        grouped.setdefault(find(cluster.id), []).append(cluster)

    for members in grouped.values():
        keeper = min(members, key=lambda cluster: (cluster.created_at, cluster.id))
        title = keeper.title
        for member in members:
            for article in member.articles:
                title = prefer_bangla_title(title, article.title)
        for other in members:
            if other.id == keeper.id:
                continue
            for article in list(other.articles):
                article.cluster = keeper
            await log_cluster_merge(
                session,
                keeper_cluster_id=keeper.id,
                other_cluster_id=other.id,
                payload={"keeper_slug": keeper.slug, "other_slug": other.slug},
            )
            await session.flush()
            await session.delete(other)
        if title != keeper.title:
            keeper.title = title

    await session.flush()


async def _freeze_social_preview(
    article: Article,
    *,
    rss_image_url: str | None,
    fetch_page: bool,
) -> None:
    """Snapshot the share card once. A later edit must not replace it."""
    if article.social_preview_captured_at is not None:
        return
    if fetch_page:
        frozen = await load_frozen_preview(
            article.url,
            headline=article.title,
            excerpt=article.excerpt,
            rss_image_url=rss_image_url,
        )
    else:
        from app.services.social_preview import freeze_social_preview

        frozen = freeze_social_preview(
            headline=article.title,
            excerpt=article.excerpt,
            rss_image_url=rss_image_url,
            html=None,
        )
    article.social_preview_title = frozen.title
    article.social_preview_description = frozen.description
    article.social_preview_image_url = frozen.image_url
    article.social_preview_captured_at = datetime.now(timezone.utc)


async def _note_correction(
    article: Article,
    title: str,
    excerpt: str | None,
    *,
    fetch_page: bool,
) -> None:
    if article.correction_noted:
        return
    if text_notes_correction(title) or text_notes_correction(excerpt):
        article.correction_noted = True
        return
    if fetch_page and await page_notes_correction(article.url):
        article.correction_noted = True


async def maybe_refresh_cluster_summary(session: AsyncSession, cluster: Cluster) -> bool:
    """Cluster blurbs are built from RSS excerpts on the frontend — no AI summary."""
    return False


def _touch_cluster(cluster: Cluster, *, at: datetime) -> None:
    cluster.updated_at = at
    if cluster.last_article_at is None or at > cluster.last_article_at:
        cluster.last_article_at = at


def _apply_item_fields(
    article: Article,
    item: ParsedFeedItem,
    source: Source,
    *,
    ingest_feed_url: str | None,
    now: datetime,
) -> None:
    if item.rss_guid and not article.rss_guid:
        article.rss_guid = item.rss_guid
    if item.author and not article.author:
        article.author = item.author
    if item.section and not article.section:
        article.section = item.section
    if item.body_text and not article.body_text:
        article.body_text = item.body_text
    if item.image_url and not article.image_url:
        article.image_url = item.image_url
    if ingest_feed_url:
        article.ingest_feed_url = ingest_feed_url
    article.perspective = resolve_article_perspective(source)
    stamp_rumor_fields(article, assess_rumor_coverage(article.title, article.excerpt))
    article.last_ingested_at = now
    article.updated_at = now
    if article.first_seen_at is None:
        article.first_seen_at = item.published_at or now
    if article.availability_status == "unknown":
        article.availability_status = "ok"


async def _articles_by_url(session: AsyncSession, urls: list[str]) -> dict[str, Article]:
    found: dict[str, Article] = {}
    unique = list(dict.fromkeys(url for url in urls if url))
    for start in range(0, len(unique), _URL_LOOKUP_CHUNK):
        chunk = unique[start : start + _URL_LOOKUP_CHUNK]
        rows = (
            await session.scalars(
                select(Article).options(selectinload(Article.cluster)).where(Article.url.in_(chunk))
            )
        ).all()
        for article in rows:
            found[article.url] = article
    return found


async def _load_feed_validators(
    session: AsyncSession,
    urls: list[str],
) -> dict[str, tuple[str | None, str | None]]:
    usable = list(dict.fromkeys(url for url in urls if url and len(url) <= _FEED_URL_MAX))
    found: dict[str, tuple[str | None, str | None]] = {}
    for start in range(0, len(usable), _URL_LOOKUP_CHUNK):
        chunk = usable[start : start + _URL_LOOKUP_CHUNK]
        rows = (
            await session.scalars(select(FeedPullCache).where(FeedPullCache.feed_url.in_(chunk)))
        ).all()
        for row in rows:
            found[row.feed_url] = (row.etag, row.last_modified)
    return found


async def _store_feed_validators(
    session: AsyncSession,
    feed_url: str,
    etag: str | None,
    last_modified: str | None,
) -> None:
    if len(feed_url) > _FEED_URL_MAX:
        return
    existing = await session.get(FeedPullCache, feed_url)
    now = datetime.now(timezone.utc)
    if existing is None:
        if not etag and not last_modified:
            return
        session.add(
            FeedPullCache(
                feed_url=feed_url,
                etag=etag,
                last_modified=last_modified,
                updated_at=now,
            )
        )
        return
    existing.etag = etag
    existing.last_modified = last_modified
    existing.updated_at = now


async def persist_feed_items(
    session: AsyncSession,
    source: Source,
    items: list[ParsedFeedItem],
    result: IngestResult,
    *,
    ingest_feed_url: str | None = None,
    check_availability: bool = False,
    fetch_social_preview_page: bool = False,
    match_index: ClusterMatchIndex | None = None,
) -> None:
    since = datetime.now(timezone.utc) - timedelta(hours=CLUSTER_LOOKBACK_HOURS)
    prepared: list[tuple[ParsedFeedItem, str]] = []
    for item in items:
        clean_title = normalize_article_title(item.title)
        if clean_title:
            prepared.append((item, clean_title))
    if not prepared:
        return

    by_url = await _articles_by_url(session, [item.url for item, _title in prepared])
    if match_index is None:
        match_index = await load_cluster_match_index(session, since)

    for index, (item, clean_title) in enumerate(prepared):
        now = datetime.now(timezone.utc)
        topic_guess = infer_story_topic(
            title=clean_title,
            section=item.section,
            tags=item.tags,
            feed_url=ingest_feed_url,
        )

        existing = by_url.get(item.url)
        if existing is not None:
            title_changed = normalize_article_title(existing.title) != clean_title
            excerpt_changed = bool(item.excerpt) and item.excerpt != existing.excerpt
            if not title_changed and not excerpt_changed:
                if item.image_url and not existing.image_url:
                    _apply_item_fields(
                        existing,
                        item,
                        source,
                        ingest_feed_url=ingest_feed_url,
                        now=now,
                    )
                elif not existing.image_url:
                    await fill_lead_image_from_publisher(existing, item)
                    result.articles_skipped_duplicate += 1
                else:
                    result.articles_skipped_duplicate += 1
                continue
            if item.excerpt and item.excerpt != existing.excerpt:
                await note_article_excerpt(session, existing, existing.excerpt)
                existing.excerpt = item.excerpt
                await note_article_excerpt(session, existing, item.excerpt)
            elif item.excerpt:
                await note_article_excerpt(session, existing, item.excerpt)
            revised = await note_article_title(session, existing, clean_title)
            if revised:
                result.titles_revised += 1
            else:
                result.articles_skipped_duplicate += 1
            _apply_item_fields(existing, item, source, ingest_feed_url=ingest_feed_url, now=now)
            if not existing.image_url:
                await fill_lead_image_from_publisher(existing, item)
            await _note_correction(existing, clean_title, item.excerpt, fetch_page=revised)
            if existing.cluster is not None:
                _touch_cluster(existing.cluster, at=now)
                apply_topic_to_cluster(existing.cluster, topic_guess)
            if check_availability and (revised or index % 25 == 0):
                await refresh_article_availability(existing)
            continue

        cluster = await match_index.resolve(session, clean_title)
        if cluster is None:
            cluster = None
            for attempt in range(6):
                slug = await unique_cluster_slug(session, clean_title)
                if attempt:
                    digest = hashlib.sha256(f"{slug}:{attempt}".encode()).hexdigest()[:8]
                    slug = f"{slug[:70].rstrip('-')}-{digest}"
                candidate = Cluster(
                    slug=slug,
                    title=clean_title,
                    topic_id=topic_guess.topic_id,
                    category=topic_guess.category,
                    category_bn=topic_guess.category_bn,
                    created_at=now,
                    updated_at=now,
                    last_article_at=now,
                )
                try:
                    async with session.begin_nested():
                        session.add(candidate)
                        await session.flush()
                except IntegrityError:
                    continue
                cluster = candidate
                result.clusters_created += 1
                match_index.remember_cluster(cluster)
                break
            if cluster is None:
                result.errors.append(f"Could not store a cluster for: {clean_title[:80]}")
                continue
        else:
            result.clusters_updated += 1
            bangla_title = prefer_bangla_title(cluster.title, clean_title)
            if bangla_title != cluster.title:
                cluster.title = bangla_title
            apply_topic_to_cluster(cluster, topic_guess)
            _touch_cluster(cluster, at=now)
            match_index.remember_cluster(cluster)

        article = Article(
            source_id=source.id,
            cluster=cluster,
            title=clean_title,
            url=item.url,
            excerpt=item.excerpt,
            image_url=item.image_url,
            published_at=item.published_at,
            first_seen_at=item.published_at or now,
            availability_status="ok",
        )
        session.add(article)
        await session.flush()
        _apply_item_fields(article, item, source, ingest_feed_url=ingest_feed_url, now=now)
        await fill_lead_image_from_publisher(article, item)
        if item.excerpt:
            await note_article_excerpt(session, article, item.excerpt)
        await note_article_title(session, article, clean_title)
        await _freeze_social_preview(
            article,
            rss_image_url=item.image_url,
            fetch_page=fetch_social_preview_page,
        )
        await _note_correction(article, clean_title, item.excerpt, fetch_page=False)
        result.articles_created += 1
        by_url[item.url] = article
        match_index.remember_article(cluster.id, clean_title)
        await session.flush()

        if await maybe_refresh_cluster_summary(session, cluster):
            result.clusters_updated += 1


async def _begin_ingest_transaction(session: AsyncSession) -> None:
    await session.execute(text("SET LOCAL statement_timeout TO '180s'"))


def _append_source_outcome(
    result: IngestResult,
    source: Source,
    *,
    status: str,
    articles_created: int = 0,
    error: str | None = None,
) -> None:
    result.source_outcomes.append(
        IngestSourceOutcomeRow(
            source_id=source.id,
            name=source.name,
            status=status,
            articles_created=articles_created,
            error=error,
        )
    )


async def ingest_source(
    session: AsyncSession,
    source: Source,
    result: IngestResult,
    *,
    merge_after: bool = True,
    prefetched: list[FeedFetchOutcome] | None = None,
    match_index: ClusterMatchIndex | None = None,
) -> None:
    if not source_uses_rss_pull(source):
        return

    since = datetime.now(timezone.utc) - timedelta(hours=CLUSTER_LOOKBACK_HOURS)
    created_before = result.articles_created
    result.sources_processed += 1
    feed_urls = feed_urls_for_source(source)

    if prefetched is None:
        validators = await _load_feed_validators(session, feed_urls)
        await session.commit()
        prefetched = await fetch_feeds_politely(
            [
                FeedJob(source_id=source.id, source_name=source.name, feed_url=feed_url)
                for feed_url in feed_urls
            ],
            validators,
        )
        await _begin_ingest_transaction(session)

    if match_index is None:
        match_index = await load_cluster_match_index(session, since)

    by_feed = {(item.source_id, item.feed_url): item for item in prefetched}
    feed_errors = 0
    last_error: str | None = None

    for feed_url in feed_urls:
        outcome = by_feed.get((source.id, feed_url))
        if outcome is None:
            message = f"{source.name} ({feed_url}): missing fetch result"
            logger.warning("RSS fetch failed: %s", message)
            result.errors.append(message)
            feed_errors += 1
            last_error = message
            continue
        if outcome.error:
            logger.warning("RSS fetch failed: %s", outcome.error)
            result.errors.append(outcome.error)
            feed_errors += 1
            last_error = outcome.error
            continue
        if outcome.not_modified:
            result.feeds_not_modified += 1
            logger.info("Feed unchanged: %s", feed_url)
            continue

        result.articles_fetched += len(outcome.items)
        await persist_feed_items(
            session,
            source,
            outcome.items,
            result,
            ingest_feed_url=feed_url,
            match_index=match_index,
        )
        await _store_feed_validators(session, feed_url, outcome.etag, outcome.last_modified)

    if merge_after:
        await merge_cross_language_clusters(session, since)
    articles_created = result.articles_created - created_before
    if feed_urls and feed_errors >= len(feed_urls):
        _append_source_outcome(
            result,
            source,
            status="failed",
            articles_created=articles_created,
            error=last_error,
        )
    else:
        _append_source_outcome(result, source, status="success", articles_created=articles_created)


async def run_rss_ingest_for_source(session: AsyncSession, source_id: int) -> IngestResult:
    await _begin_ingest_transaction(session)
    result = IngestResult()
    source = await session.get(Source, source_id)
    if source is None:
        raise LookupError("Source not found.")
    if source.disabled:
        raise ValueError("Source is disabled and will not be ingested.")
    if not source_uses_rss_pull(source):
        raise ValueError(
            "This source is in file-import mode. Upload a feed file or save a live RSS URL to switch.",
        )
    await ingest_source(session, source, result)
    await session.commit()
    return result


async def run_rss_ingest(
    session: AsyncSession,
    *,
    on_source_finished: Callable[[IngestResult, int, int], None] | None = None,
) -> IngestResult:
    result = IngestResult()
    await _begin_ingest_transaction(session)
    await ensure_sources_seeded(session)
    await session.flush()

    sources = list(
        (
            await session.scalars(
                select(Source).where(Source.disabled.is_(False)).order_by(Source.name)
            )
        ).all()
    )
    since = datetime.now(timezone.utc) - timedelta(hours=CLUSTER_LOOKBACK_HOURS)
    jobs = [
        FeedJob(source_id=source.id, source_name=source.name, feed_url=feed_url)
        for source in sources
        if source_uses_rss_pull(source)
        for feed_url in feed_urls_for_source(source)
    ]
    validators = await _load_feed_validators(session, [job.feed_url for job in jobs])
    match_index = await load_cluster_match_index(session, since)
    await session.commit()

    fetched = await fetch_feeds_politely(jobs, validators)
    by_source: dict[int, list[FeedFetchOutcome]] = {}
    for outcome in fetched:
        by_source.setdefault(outcome.source_id, []).append(outcome)

    total = len(sources)
    done = 0
    for source in sources:
        source_name = source.name
        source_id = source.id
        await _begin_ingest_transaction(session)
        if not source_uses_rss_pull(source):
            _append_source_outcome(
                result,
                source,
                status="skipped",
                error="File-import or placeholder feed — use admin upload or set live RSS.",
            )
        else:
            try:
                await ingest_source(
                    session,
                    source,
                    result,
                    merge_after=False,
                    prefetched=by_source.get(source_id, []),
                    match_index=match_index,
                )
            except Exception as exc:  # noqa: BLE001 — continue other outlets after one failure
                logger.exception("Ingest failed for source %s", source_name)
                await session.rollback()
                await _begin_ingest_transaction(session)
                match_index = await load_cluster_match_index(session, since)
                detail = public_exception_text(exc)
                result.errors.append(f"{source_name}: {detail}")
                result.source_outcomes.append(
                    IngestSourceOutcomeRow(
                        source_id=source_id,
                        name=source_name,
                        status="failed",
                        error=detail,
                    )
                )
        done += 1
        if on_source_finished is not None:
            on_source_finished(result, done, total)
        try:
            await session.commit()
        except Exception as exc:
            logger.exception("Ingest commit failed after %s", source_name)
            await session.rollback()
            await _begin_ingest_transaction(session)
            match_index = await load_cluster_match_index(session, since)
            await session.commit()
            detail = public_exception_text(exc)
            result.errors.append(f"{source_name} (commit): {detail}")
            result.source_outcomes.append(
                IngestSourceOutcomeRow(
                    source_id=source_id,
                    name=source_name,
                    status="failed",
                    error=detail,
                )
            )

    try:
        await _begin_ingest_transaction(session)
        await merge_cross_language_clusters(session, since)
        await session.commit()
    except Exception as exc:  # noqa: BLE001
        logger.exception("Cross-language cluster merge failed")
        await session.rollback()
        result.errors.append(f"Cross-language merge: {public_exception_text(exc)}")
    return result
