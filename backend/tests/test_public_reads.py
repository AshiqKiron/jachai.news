"""Public feed queries stay index-shaped when the article table is large."""

from __future__ import annotations

import unittest
from datetime import datetime, timezone

from sqlalchemy.dialects import postgresql

from app.models.article import Article
from app.services.admin_stats import recent_cluster_overview_statement
from app.services.public_reads import (
    PUBLIC_LIST_ARTICLE_CAP,
    TotalCountCache,
    article_list_statement,
    article_newest_first_key,
    capped_cluster_articles_statement,
    cluster_page_statement,
    rumor_list_statement,
)


def _sql(statement: object) -> str:
    compiled = statement.compile(dialect=postgresql.dialect())  # type: ignore[attr-defined]
    return str(compiled).lower()


class PublicReadQueryTests(unittest.TestCase):
    def test_cluster_page_orders_on_the_created_at_index(self) -> None:
        sql = _sql(cluster_page_statement(50, 0))
        self.assertIn("order by clusters.created_at desc, clusters.id desc", sql)
        self.assertIn("limit", sql)
        self.assertNotIn("articles", sql)

    def test_article_list_sorts_by_published_at_and_skips_body_text(self) -> None:
        sql = _sql(
            article_list_statement(limit=20, offset=0, source_id=None, disabled_source_ids=[4, 9])
        )
        self.assertIn("order by articles.published_at desc nulls last, articles.id desc", sql)
        self.assertIn("articles.source_id not in", sql)
        self.assertNotIn("body_text", sql)
        self.assertNotIn("ingest_feed_url", sql)
        self.assertNotIn("social_preview_description", sql)
        self.assertIn("limit", sql)

    def test_source_article_list_filters_one_source(self) -> None:
        sql = _sql(article_list_statement(limit=20, offset=40, source_id=7))
        self.assertIn("articles.source_id =", sql)
        self.assertIn("offset", sql)

    def test_rumor_list_uses_the_partial_index_predicate(self) -> None:
        sql = _sql(rumor_list_statement(20, 0))
        self.assertIn("articles.is_rumor is true", sql)
        self.assertIn("published_at desc nulls last", sql)
        self.assertNotIn("body_text", sql)

    def test_cluster_articles_stop_at_the_cap_per_cluster(self) -> None:
        sql = _sql(capped_cluster_articles_statement([3, 9], PUBLIC_LIST_ARTICLE_CAP))
        self.assertIn("lateral", sql)
        self.assertIn("unnest", sql)
        self.assertIn("limit", sql)
        self.assertNotIn("body_text", sql)
        self.assertNotIn("ingest_feed_url", sql)
        self.assertIn("social_preview_title", sql)

    def test_admin_recent_clusters_limit_before_counting_articles(self) -> None:
        sql = _sql(recent_cluster_overview_statement(12))
        self.assertIn("limit", sql)
        self.assertIn("group by clusters.id", sql)
        self.assertLess(sql.index("limit"), sql.index("left outer join articles"))

    def test_newest_first_puts_undated_articles_last(self) -> None:
        dated = Article(
            id=2,
            source_id=1,
            title="dated",
            url="https://example.com/dated",
            published_at=datetime(2026, 12, 1, tzinfo=timezone.utc),
        )
        undated = Article(id=1, source_id=1, title="undated", url="https://example.com/undated")
        ordered = sorted([undated, dated], key=article_newest_first_key)
        self.assertEqual([row.id for row in ordered], [2, 1])


class TotalCountCacheTests(unittest.TestCase):
    def test_count_cache_expires(self) -> None:
        cache = TotalCountCache(ttl_seconds=15.0)
        cache.store("clusters", 1000, now=100.0)
        self.assertEqual(cache.get("clusters", now=110.0), 1000)
        self.assertIsNone(cache.get("clusters", now=115.0))
        cache.store("clusters", 1001, now=120.0)
        cache.clear()
        self.assertIsNone(cache.get("clusters", now=121.0))
