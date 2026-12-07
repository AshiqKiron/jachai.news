import pytest

from app.services.ai_input_sanitizer import InputValidationError, sanitize_plain_text, validate_http_url
from app.services.article_enrichment import strip_html_to_text
from app.services.rss_parser import _parse_feed_body


def test_strip_html_drops_script_and_event_handlers() -> None:
    text = strip_html_to_text("<script>alert(1)</script><img src=x onerror=alert(1)>Headline")
    assert text == "Headline"


def test_sanitize_plain_text_strips_tags() -> None:
    cleaned = sanitize_plain_text("<b>The council met yesterday</b> and voted.")
    assert "<" not in cleaned.text
    assert "council met yesterday" in cleaned.text


def test_validate_http_url_blocks_scripts_and_private_hosts() -> None:
    blocked = [
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "http://127.0.0.1/admin",
        "http://2130706433/",
        "http://0177.0.0.1/",
        "http://127.1/",
        "http://user:pass@example.com/path",
        "http://169.254.169.254/latest/meta-data",
        "http://localhost/secret",
        "http://metadata.google.internal/",
        "file:///etc/passwd",
    ]
    for url in blocked:
        with pytest.raises(InputValidationError):
            validate_http_url(url)

    allowed = validate_http_url("https://www.prothomalo.com/bangladesh/article/1")
    assert allowed.startswith("https://www.prothomalo.com/")


def test_parse_feed_drops_javascript_links_and_script_titles() -> None:
    xml = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel>
      <item>
        <title><![CDATA[<script>alert(1)</script>Unsafe]]></title>
        <link>javascript:alert(1)</link>
      </item>
      <item>
        <title>Safe headline</title>
        <link>https://www.thedailystar.net/news/safe</link>
        <description><![CDATA[<b>Plain</b> excerpt]]></description>
      </item>
    </channel></rss>"""
    items = _parse_feed_body(xml)
    assert len(items) == 1
    assert items[0].title == "Safe headline"
    assert items[0].url == "https://www.thedailystar.net/news/safe"
    assert items[0].excerpt == "Plain excerpt"
