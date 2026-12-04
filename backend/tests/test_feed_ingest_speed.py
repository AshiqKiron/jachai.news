import asyncio

import httpx

from app.services.feed_polite_fetch import FeedJob, fetch_feeds_politely
from app.services.rss_ingestion import ClusterMatchIndex
from app.services.rss_parser import fetch_feed

_RSS = """<?xml version="1.0"?>
<rss version="2.0"><channel>
<item><title>Hello</title><link>https://example.com/a</link></item>
</channel></rss>
"""


def test_match_index_reuses_loaded_headlines() -> None:
    index = ClusterMatchIndex(
        clusters=[(7, "Government raises fuel prices again")],
        articles=[],
    )
    assert index.match_id("Government raises fuel prices again") == 7
    assert index.match_id("A completely different cricket auction") is None

    index.remember_article(7, "Government raises fuel prices again today")
    assert index.match_id("Government raises fuel prices again today") == 7


def test_conditional_get_stops_on_not_modified() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["if-none-match"] == '"v1"'
        assert "Mozilla" in request.headers["user-agent"]
        return httpx.Response(304, headers={"ETag": '"v1"'})

    async def run() -> None:
        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(transport=transport) as client:
            result = await fetch_feed("https://paper.example/feed", etag='"v1"', client=client)
        assert result.not_modified is True
        assert result.items == []
        assert result.etag == '"v1"'

    asyncio.run(run())


def test_fresh_feed_keeps_etag_and_items() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert "if-none-match" not in request.headers
        return httpx.Response(200, headers={"ETag": '"v2"'}, text=_RSS)

    async def run() -> None:
        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(transport=transport) as client:
            result = await fetch_feed("https://paper.example/feed", client=client)
        assert result.not_modified is False
        assert result.etag == '"v2"'
        assert result.items[0].title == "Hello"

    asyncio.run(run())


def test_same_host_fetches_do_not_overlap() -> None:
    active: dict[str, int] = {}
    max_hosts = 0

    async def run() -> None:
        nonlocal max_hosts

        real_fetch = __import__(
            "app.services.feed_polite_fetch",
            fromlist=["fetch_feed"],
        )

        original = real_fetch.fetch_feed

        async def fake_fetch(url: str, **kwargs: object) -> object:
            host = url.split("/")[2]
            active[host] = active.get(host, 0) + 1
            assert active[host] == 1
            nonlocal max_hosts
            max_hosts = max(max_hosts, sum(1 for count in active.values() if count))
            await asyncio.sleep(0.02)
            active[host] -= 1
            from app.services.rss_parser import FeedFetchResult

            return FeedFetchResult(items=[], not_modified=True, etag=None, last_modified=None)

        real_fetch.fetch_feed = fake_fetch
        try:
            jobs = [
                FeedJob(1, "A", "https://one.example/rss"),
                FeedJob(1, "A", "https://one.example/sports"),
                FeedJob(2, "B", "https://two.example/rss"),
            ]
            outcomes = await fetch_feeds_politely(
                jobs,
                {},
                host_concurrency=4,
                same_host_delay_seconds=0,
            )
        finally:
            real_fetch.fetch_feed = original

        assert len(outcomes) == 3
        assert max_hosts >= 2

    asyncio.run(run())
