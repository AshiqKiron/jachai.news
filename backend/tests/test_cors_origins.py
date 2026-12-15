from app.core.config import Settings
from app.core.cors_origins import origin_from_url, resolve_cors_origins


def test_origin_from_url_accepts_site_host() -> None:
    assert origin_from_url("https://khatinews.com") == "https://khatinews.com"
    assert origin_from_url("khatinews.com") == "https://khatinews.com"


def test_resolve_cors_origins_merges_site_urls() -> None:
    settings = Settings(
        cors_origins=["http://localhost:3000"],
        site_url="https://khatinews.com",
        admin_site_url="https://admin.khatinews.com",
    )
    origins = resolve_cors_origins(settings)
    assert "http://localhost:3000" in origins
    assert "https://khatinews.com" in origins
    assert "https://admin.khatinews.com" in origins