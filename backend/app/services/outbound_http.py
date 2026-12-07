"""Fetch a public http(s) URL without following redirects onto private hosts."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from urllib.parse import urljoin, urlparse

import httpx

from app.services.ai_input_sanitizer import InputValidationError, assert_resolved_host_is_public, validate_http_url

_REDIRECTS = frozenset({301, 302, 303, 307, 308})


class PublicFetchError(InputValidationError):
    """The URL is not safe to request, or the response cannot be used."""


@dataclass(frozen=True)
class PublicFetchResult:
    status_code: int
    final_url: str
    body: bytes

    @property
    def text(self) -> str:
        return self.body.decode("utf-8", errors="ignore")


async def assert_public_fetch_url(url: str) -> str:
    cleaned = validate_http_url(url)
    host = urlparse(cleaned).hostname or ""
    await asyncio.to_thread(assert_resolved_host_is_public, host)
    return cleaned


async def fetch_public_url(
    url: str,
    *,
    method: str = "GET",
    timeout: float = 12.0,
    headers: dict[str, str] | None = None,
    max_bytes: int = 64_000,
    max_redirects: int = 3,
    stop_at: bytes | None = None,
    error_if_truncated: bool = False,
) -> PublicFetchResult:
    current = await assert_public_fetch_url(url)
    verb = method.upper()
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=False, headers=headers) as client:
        for hop in range(max_redirects + 1):
            if verb == "HEAD":
                response = await client.request("HEAD", current)
                if response.status_code in _REDIRECTS:
                    location = response.headers.get("location")
                    if not location or hop == max_redirects:
                        raise PublicFetchError("Too many redirects.")
                    current = await assert_public_fetch_url(urljoin(current, location.strip()))
                    continue
                return PublicFetchResult(status_code=response.status_code, final_url=current, body=b"")

            async with client.stream(verb, current) as response:
                if response.status_code in _REDIRECTS:
                    location = response.headers.get("location")
                    if not location or hop == max_redirects:
                        raise PublicFetchError("Too many redirects.")
                    current = await assert_public_fetch_url(urljoin(current, location.strip()))
                    continue
                buf = bytearray()
                async for chunk in response.aiter_bytes():
                    buf.extend(chunk)
                    if stop_at and stop_at in buf.lower():
                        break
                    if len(buf) > max_bytes:
                        if error_if_truncated:
                            raise PublicFetchError("URL response is too large.")
                        break
                return PublicFetchResult(
                    status_code=response.status_code,
                    final_url=current,
                    body=bytes(buf[:max_bytes]),
                )
        raise PublicFetchError("Too many redirects.")
