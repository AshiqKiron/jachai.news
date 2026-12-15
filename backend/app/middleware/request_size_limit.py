"""Reject oversized request bodies before route handlers run."""

from __future__ import annotations

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings
from app.services.feed_file_import import MAX_UPLOAD_BYTES

_DEFAULT_MAX_BODY_BYTES = 2 * 1024 * 1024
_IMPORT_PATH_SUFFIX = "/import"


def _max_body_bytes_for_path(path: str) -> int:
    if path.endswith(_IMPORT_PATH_SUFFIX):
        # Feed file uploads (admin multipart) — matches feed_file_import cap + small overhead
        return MAX_UPLOAD_BYTES + 512 * 1024
    return settings.api_max_body_bytes or _DEFAULT_MAX_BODY_BYTES


class RequestSizeLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        if request.method in {"GET", "HEAD", "OPTIONS"}:
            return await call_next(request)

        content_length = request.headers.get("content-length")
        if content_length is None:
            return await call_next(request)

        try:
            size = int(content_length)
        except ValueError:
            return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length."})

        if size < 0:
            return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length."})

        limit = _max_body_bytes_for_path(request.url.path)
        if size > limit:
            return JSONResponse(
                status_code=413,
                content={"detail": "Request body too large."},
            )

        return await call_next(request)