from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import app


def test_openapi_hidden_when_docs_disabled(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.middleware.docs_guard.settings",
        Settings(api_expose_docs=False, sentry_environment="production"),
    )
    monkeypatch.setattr(
        "app.middleware.rate_limit_middleware.settings",
        Settings(api_expose_docs=False, sentry_environment="production", rate_limit_enabled=False),
    )
    client = TestClient(app)
    for path in ("/openapi.json", "/docs", "/redoc", "/api/v1/openapi.json"):
        response = client.get(path)
        assert response.status_code == 404


def test_oversized_json_body_rejected(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.middleware.request_size_limit.settings",
        Settings(api_max_body_bytes=64, rate_limit_enabled=False),
    )
    client = TestClient(app)
    response = client.post(
        "/api/v1/verify",
        content="x" * 128,
        headers={"Content-Type": "application/json", "Content-Length": "128"},
    )
    assert response.status_code == 413