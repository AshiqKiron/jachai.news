"""Hide OpenAPI / Swagger when API docs are disabled."""

from __future__ import annotations

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings


class DocsGuardMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        if settings.expose_openapi:
            return await call_next(request)

        path = request.url.path.rstrip("/") or "/"
        blocked = {"/docs", "/redoc", "/openapi.json"}
        openapi_path = f"{settings.api_v1_prefix}/openapi.json".rstrip("/")
        blocked.add(openapi_path)

        if path in blocked or path.startswith("/docs/") or path.startswith("/redoc/"):
            return JSONResponse(status_code=404, content={"detail": "Not found."})

        return await call_next(request)