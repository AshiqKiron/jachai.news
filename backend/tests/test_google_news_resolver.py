import pytest

from app.services.google_news_resolver import candidate_publisher_page_urls
from app.services.rss_parser import ParsedFeedItem


def test_financial_express_google_news_guess() -> None:
    item = ParsedFeedItem(
        title="Tourism and SDGs: Bangladesh boasts ample potential to score - The Financial Express",
        url="https://news.google.com/rss/articles/CBMiabc?oc=5",
        excerpt="Tourism and SDGs…",
        image_url=None,
        published_at=None,
        publisher_site_url="https://thefinancialexpress.com.bd/",
        publisher_name="The Financial Express",
    )
    urls = candidate_publisher_page_urls(item)
    assert urls[0] == (
        "https://thefinancialexpress.com.bd/views/views/"
        "tourism-and-sdgs-bangladesh-boasts-ample-potential-to-score"
    )


def test_fill_lead_image_from_publisher(monkeypatch: pytest.MonkeyPatch) -> None:
    import asyncio

    from app.models.article import Article
    from app.services.google_news_resolver import fill_lead_image_from_publisher

    async def fake_preview(url: str, **kwargs: object) -> object:
        from app.services.social_preview import SocialPreview

        assert "tourism-and-sdgs" in url
        return SocialPreview(
            title="Tourism",
            description=None,
            image_url="https://thefe-bd.sgp1.cdn.digitaloceanspaces.com/posts/124431/p4-tourism-nov10.jpg",
        )

    monkeypatch.setattr(
        "app.services.google_news_resolver.load_frozen_preview",
        fake_preview,
    )
    item = ParsedFeedItem(
        title="Tourism and SDGs: Bangladesh boasts ample potential to score - The Financial Express",
        url="https://news.google.com/rss/articles/CBMiabc?oc=5",
        excerpt=None,
        image_url=None,
        published_at=None,
        publisher_site_url="https://thefinancialexpress.com.bd/",
        publisher_name="The Financial Express",
    )
    article = Article(
        title=item.title,
        url=item.url,
        excerpt=item.excerpt,
    )
    assert asyncio.run(fill_lead_image_from_publisher(article, item)) is True
    assert article.image_url is not None
    assert "p4-tourism-nov10.jpg" in article.image_url