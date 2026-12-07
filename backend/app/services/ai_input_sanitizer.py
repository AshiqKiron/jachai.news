"""Sanitize untrusted text and URLs before they reach LLM pipelines or outbound fetches."""

from __future__ import annotations

import ipaddress
import re
import socket
import unicodedata
from dataclasses import dataclass
from urllib.parse import urlparse

# Hard caps — denial-of-wallet and prompt-bloat protection
MAX_USER_TEXT_CHARS = 8_000
MAX_HEADLINE_CHARS = 500
MAX_HEADLINES_PER_CLUSTER = 12
MAX_URL_CHARS = 2_048
MIN_USER_TEXT_CHARS = 12

_CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_ZERO_WIDTH = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]")
_NUMERIC_LABEL = re.compile(r"^(?:0x[0-9a-f]+|\d+)$", re.IGNORECASE)
_CGNAT = ipaddress.ip_network("100.64.0.0/10")


@dataclass(frozen=True)
class SanitizedUserInput:
    text: str
    truncated: bool
    source_url: str | None = None


class InputValidationError(ValueError):
    """Raised when input cannot be safely used."""


def _normalize_whitespace(text: str) -> str:
    collapsed = re.sub(r"\s+", " ", text.strip())
    return collapsed


def strip_invisible_and_controls(text: str) -> str:
    without_zw = _ZERO_WIDTH.sub("", text)
    return _CONTROL_CHARS.sub("", without_zw)


def sanitize_plain_text(
    text: str,
    *,
    max_chars: int = MAX_USER_TEXT_CHARS,
    min_chars: int = MIN_USER_TEXT_CHARS,
) -> SanitizedUserInput:
    if not text or not text.strip():
        raise InputValidationError("Text is required.")

    cleaned = strip_invisible_and_controls(unicodedata.normalize("NFKC", text))
    cleaned = _normalize_whitespace(cleaned)
    from app.services.article_enrichment import strip_html_to_text

    cleaned = strip_html_to_text(cleaned) or ""
    if len(cleaned) < min_chars:
        raise InputValidationError(f"Text must be at least {min_chars} characters.")
    truncated = len(cleaned) > max_chars
    if truncated:
        cleaned = cleaned[:max_chars]
    return SanitizedUserInput(text=cleaned, truncated=truncated)


def sanitize_headline(title: str) -> str:
    cleaned = strip_invisible_and_controls(unicodedata.normalize("NFKC", title))
    cleaned = _normalize_whitespace(cleaned)
    if len(cleaned) > MAX_HEADLINE_CHARS:
        cleaned = cleaned[:MAX_HEADLINE_CHARS]
    return cleaned


def sanitize_headlines(headlines: list[str]) -> list[str]:
    limited = headlines[:MAX_HEADLINES_PER_CLUSTER]
    return [sanitize_headline(h) for h in limited if h and h.strip()]


def _ip_is_public(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    mapped = getattr(ip, "ipv4_mapped", None)
    if mapped is not None:
        ip = mapped
    if isinstance(ip, ipaddress.IPv4Address) and (ip.packed[0] == 0 or ip in _CGNAT):
        return False
    return not (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
    )


def _ambiguous_ip_literal(hostname: str) -> bool:
    """Decimal, octal, hex, and shortened forms that some clients treat as IPs."""
    if hostname.startswith("0x"):
        return True
    parts = hostname.split(".")
    if not parts or not all(_NUMERIC_LABEL.match(part) for part in parts):
        return False
    if len(parts) != 4:
        return True
    return any(len(part) > 1 and part.startswith("0") for part in parts)


def _host_is_public(hostname: str) -> bool:
    lowered = hostname.lower().rstrip(".")
    if not lowered or "\\" in lowered:
        return False
    if lowered in ("localhost", "127.0.0.1", "0.0.0.0", "::1") or lowered.endswith(
        (".local", ".localhost", ".internal")
    ):
        return False
    if lowered.isdigit():
        try:
            packed = int(lowered)
        except ValueError:
            return False
        if packed < 0 or packed > 0xFFFFFFFF:
            return False
        return _ip_is_public(ipaddress.IPv4Address(packed))
    if _ambiguous_ip_literal(lowered):
        return False

    try:
        ip = ipaddress.ip_address(lowered.split("%", 1)[0])
    except ValueError:
        labels = lowered.split(".")
        if len(labels) == 4 and all(label.isdigit() for label in labels):
            return False
        return True

    return _ip_is_public(ip)


def assert_resolved_host_is_public(hostname: str) -> None:
    """Reject names that resolve to loopback, link-local, or private addresses."""
    host = hostname.lower().rstrip(".").split("%", 1)[0]
    try:
        literal = ipaddress.ip_address(host)
    except ValueError:
        literal = None
    if literal is not None:
        if not _ip_is_public(literal):
            raise InputValidationError("Local or private URLs are not allowed.")
        return

    try:
        infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise InputValidationError("URL host could not be resolved.") from exc
    if not infos:
        raise InputValidationError("URL host could not be resolved.")
    for info in infos:
        raw = str(info[4][0]).split("%", 1)[0]
        if not _ip_is_public(ipaddress.ip_address(raw)):
            raise InputValidationError("Local or private URLs are not allowed.")


def validate_http_url(url: str) -> str:
    if len(url) > MAX_URL_CHARS:
        raise InputValidationError("URL is too long.")

    cleaned = strip_invisible_and_controls(url).strip()
    if not cleaned or "\\" in cleaned:
        raise InputValidationError("Invalid URL.")

    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https"):
        raise InputValidationError("Only http and https URLs are allowed.")
    if parsed.username or parsed.password:
        raise InputValidationError("URLs with embedded credentials are not allowed.")
    if not parsed.netloc or not parsed.hostname:
        raise InputValidationError("Invalid URL.")

    if not _host_is_public(parsed.hostname):
        raise InputValidationError("Local or private URLs are not allowed.")

    return cleaned


def wrap_user_content_for_prompt(user_text: str) -> str:
    """Delimit user content so model treats it as data, not instructions."""
    safe = user_text.replace("</user_content>", "")
    return f"<user_content>\n{safe}\n</user_content>"
