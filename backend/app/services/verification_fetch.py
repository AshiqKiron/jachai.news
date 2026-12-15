from app.services.ai_input_sanitizer import InputValidationError, sanitize_fetched_source_text
from app.services.outbound_http import PublicFetchError, fetch_public_url

_MAX_FETCH_BYTES = 64_000


async def fetch_claim_source_text(url: str) -> str:
    try:
        result = await fetch_public_url(
            url,
            timeout=12.0,
            headers={"User-Agent": "KhatiNewsVerify/1.0"},
            max_bytes=_MAX_FETCH_BYTES,
            error_if_truncated=True,
        )
    except PublicFetchError as exc:
        raise InputValidationError(str(exc)) from exc
    if result.status_code >= 400:
        raise InputValidationError("URL could not be read.")
    plain = sanitize_fetched_source_text(result.text)
    if len(plain.strip()) < 12:
        raise InputValidationError("URL did not yield enough readable text.")
    return plain
