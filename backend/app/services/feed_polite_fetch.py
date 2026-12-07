"""Fetch RSS URLs across outlets together, and keep one site strictly in order."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from urllib.parse import urlparse

import httpx

from app.core.config import settings
from app.core.database_url import redact_secrets
from app.services.rss_parser import ParsedFeedItem, fetch_feed

# Four different sites at once. Section feeds of one host stay serial.
FEED_HOST_CONCURRENCY = 4
FEED_SAME_HOST_DELAY_SECONDS = 1.5


@dataclass(frozen=True)
class FeedJob:
    source_id: int
    source_name: str
    feed_url: str


@dataclass
class FeedFetchOutcome:
    source_id: int
    source_name: str
    feed_url: str
    items: list[ParsedFeedItem] = field(default_factory=list)
    not_modified: bool = False
    etag: str | None = None
    last_modified: str | None = None
    error: str | None = None


def feed_host(url: str) -> str:
    return (urlparse(url).hostname or "").lower()


async def fetch_feeds_politely(
    jobs: list[FeedJob],
    validators: dict[str, tuple[str | None, str | None]],
    *,
    host_concurrency: int = FEED_HOST_CONCURRENCY,
    same_host_delay_seconds: float = FEED_SAME_HOST_DELAY_SECONDS,
) -> list[FeedFetchOutcome]:
    """Download feeds with a cap across hosts and a pause between requests to the same host."""
    if not jobs:
        return []

    by_host: dict[str, list[FeedJob]] = {}
    for job in jobs:
        by_host.setdefault(feed_host(job.feed_url), []).append(job)

    semaphore = asyncio.Semaphore(max(host_concurrency, 1))
    outcomes: list[FeedFetchOutcome] = []
    limits = httpx.Limits(
        max_connections=max(host_concurrency, 1),
        max_keepalive_connections=max(host_concurrency, 1),
    )

    async with httpx.AsyncClient(
        timeout=settings.rss_fetch_timeout_seconds,
        follow_redirects=False,
        limits=limits,
    ) as client:

        async def run_host(host_jobs: list[FeedJob]) -> None:
            async with semaphore:
                for index, job in enumerate(host_jobs):
                    if index and same_host_delay_seconds > 0:
                        await asyncio.sleep(same_host_delay_seconds)
                    etag, last_modified = validators.get(job.feed_url, (None, None))
                    try:
                        fetched = await fetch_feed(
                            job.feed_url,
                            etag=etag,
                            last_modified=last_modified,
                            client=client,
                        )
                    except Exception as exc:  # noqa: BLE001 — one feed must not stop the rest
                        outcomes.append(
                            FeedFetchOutcome(
                                source_id=job.source_id,
                                source_name=job.source_name,
                                feed_url=job.feed_url,
                                error=redact_secrets(f"{job.source_name} ({job.feed_url}): {exc}")[:800],
                            )
                        )
                        continue
                    outcomes.append(
                        FeedFetchOutcome(
                            source_id=job.source_id,
                            source_name=job.source_name,
                            feed_url=job.feed_url,
                            items=fetched.items,
                            not_modified=fetched.not_modified,
                            etag=fetched.etag,
                            last_modified=fetched.last_modified,
                        )
                    )

        await asyncio.gather(*(run_host(host_jobs) for host_jobs in by_host.values()))

    return outcomes
