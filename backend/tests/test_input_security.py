import pytest

from app.services.ai_input_sanitizer import (
    InputValidationError,
    sanitize_plain_text,
    sanitize_short_label,
    sanitize_verification_search_query,
    validate_http_url,
    validate_image_http_url,
)
from app.services.feed_file_import import parse_uploaded_feed_file
from app.services.article_enrichment import strip_html_to_text
from app.services.rss_parser import _parse_feed_body


def test_verification_search_query_rejects_sql_metacharacters() -> None:
    with pytest.raises(InputValidationError):
        sanitize_verification_search_query("tax'; drop table verified_claims;--")
    cleaned = sanitize_verification_search_query("  load shedding  dhaka  ")
    assert cleaned == "load shedding dhaka"


def test_strip_html_drops_script_and_event_handlers() -> None:
    text = strip_html_to_text("<script>alert(1)</script><img src=x onerror=alert(1)>Headline")
    assert text == "Headline"


def test_sanitize_short_label_strips_html() -> None:
    with pytest.raises(InputValidationError):
        sanitize_short_label("<script>x</script>")
    assert sanitize_short_label("  The Daily Star  ") == "The Daily Star"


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


def test_validate_image_http_url_blocks_non_photo_paths() -> None:
    blocked = [
        "https://cdn.example.com/assets/report.pdf",
        "https://cdn.example.com/logo.svg",
        "https://cdn.example.com/page.html",
        "https://cdn.example.com/script.js",
    ]
    for url in blocked:
        with pytest.raises(InputValidationError):
            validate_image_http_url(url)

    allowed = validate_image_http_url("https://cdn.example.com/2024/photo.jpg")
    assert allowed.endswith(".jpg")
    assert validate_image_http_url("https://images.example.com/id/88421")  # extensionless CDN path


def test_feed_upload_rejects_photo_or_binary_disguised_as_feed() -> None:
    with pytest.raises(ValueError, match="Unsupported file type"):
        parse_uploaded_feed_file(b"[]", "headline.png")
    with pytest.raises(ValueError, match="text file"):
        parse_uploaded_feed_file(b"\x00\xff\xd8", "upload.json")
