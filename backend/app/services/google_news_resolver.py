"""Guess publisher article URLs when the RSS item only links to news.google.com."""

from __future__ import annotations

import logging
import re
from collections.abc import Callable
from urllib.parse import urlparse

from app.models.article import Article
from app.services.ai_input_sanitizer import validate_http_url
from app.services.rss_parser import ParsedFeedItem
from app.services.social_preview import load_frozen_preview

logger = logging.getLogger(__name__)

_GOOGLE_NEWS_HOST = "news.google.com"

# Outlets ingested via Google News search RSS (no native feed images).
_ARTICLE_PATH_CANDIDATES: dict[str, Callable[[str], list[str]]] = {
    "thefinancialexpress.com.bd": lambda slug: [f"/views/views/{slug}", f"/views/{slug}"],
}


def is_google_news_article_url(url: str | None) -> bool:
    if not url:
        return False
    try:
        host = (urlparse(url.strip()).hostname or "").lower()
    except ValueError:
        return False
    return host == _GOOGLE_NEWS_HOST or host.endswith(f".{_GOOGLE_NEWS_HOST}")


def _latin_slug_from_headline(title: str, *, source_label: str | None) -> str:
    cleaned = title.strip()
    if source_label:
        for suffix in (f" - {source_label}", f" – {source_label}"):
            if cleaned.endswith(suffix):
                cleaned = cleaned[: -len(suffix)].strip()
                break
    latin = re.sub(r"[^\w\s-]", "", cleaned, flags=re.UNICODE)
    latin = re.sub(r"[\s_]+", "-", latin.strip().lower())
    latin = re.sub(r"-+", "-", latin).strip("-")
    return latin[:120].rstrip("-") if latin else ""


def _publisher_link_from_html(html: str) -> str | None:
    for match in re.finditer(r"""href=["'](https?://[^"']+)["']""", html, flags=re.IGNORECASE):
        href = match.group(1).strip()
        if is_google_news_article_url(href):
            continue
        try:
            return validate_http_url(href)
        except Exception:
            continue
    return None


def candidate_publisher_page_urls(
    item: ParsedFeedItem,
    *,
    raw_description_html: str | None = None,
) -> list[str]:
    """URLs worth probing for og:image when the stored RSS link is Google News."""
    if raw_description_html:
        direct = _publisher_link_from_html(raw_description_html)
        if direct:
            return [direct]

    if not is_google_news_article_url(item.url):
        return [item.url]

    base = (item.publisher_site_url or "").strip()
    if not base:
        return []
    try:
        base = validate_http_url(base)
    except Exception:
        return []

    slug = _latin_slug_from_headline(item.title, source_label=item.publisher_name)
    if not slug:
        return []

    parsed = urlparse(base)
    host = (parsed.hostname or "").lower()
    paths = _ARTICLE_PATH_CANDIDATES.get(host, lambda _slug: [f"/{_slug}"])(slug)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    return [f"{origin}{path}" if path.startswith("/") else f"{origin}/{path}" for path in paths]


async def fill_lead_image_from_publisher(
    article: Article,
    item: ParsedFeedItem,
    *,
    raw_description_html: str | None = None,
) -> bool:
    """Set ``article.image_url`` from the publisher og:image when RSS had none."""
    if article.image_url:
        return False

    for page_url in candidate_publisher_page_urls(item, raw_description_html=raw_description_html):
        frozen = await load_frozen_preview(
            page_url,
            headline=article.title,
            excerpt=article.excerpt,
            rss_image_url=None,
        )
        if frozen.image_url:
            article.image_url = frozen.image_url
            if not article.social_preview_image_url:
                article.social_preview_image_url = frozen.image_url
            logger.debug("Lead image for %s from %s", article.id, page_url)
            return True
    return False