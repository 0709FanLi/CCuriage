"""Volcengine OpenAPI Signature v4 helpers.

Reference implementation adapted from official Volcengine openapi demos:
`https://github.com/volcengine/volc-openapi-demos/blob/main/signature/python/sign.py`.
"""

from __future__ import annotations

import base64
import datetime
import hashlib
import hmac
import re
from typing import Any
from urllib.parse import quote


def _utc_now() -> datetime.datetime:
    """Return timezone-aware UTC time."""

    try:
        from datetime import timezone

        return datetime.datetime.now(timezone.utc)
    except Exception:  # pragma: no cover
        class UTC(datetime.tzinfo):
            def utcoffset(self, dt):  # type: ignore[no-untyped-def]
                return datetime.timedelta(0)

            def tzname(self, dt):  # type: ignore[no-untyped-def]
                return "UTC"

            def dst(self, dt):  # type: ignore[no-untyped-def]
                return datetime.timedelta(0)

        return datetime.datetime.now(UTC())


def _norm_query(params: dict[str, Any]) -> str:
    """Canonicalize query params.

    Notes:
        - Values may be list[str] for repeated keys.
        - Spaces must be encoded as %20 (not '+').
    """

    parts: list[str] = []
    for key in sorted(params.keys()):
        value = params[key]
        if isinstance(value, list):
            for item in value:
                parts.append(
                    f'{quote(str(key), safe="-_.~")}={quote(str(item), safe="-_.~")}'
                )
        else:
            parts.append(
                f'{quote(str(key), safe="-_.~")}={quote(str(value), safe="-_.~")}'
            )
    return "&".join(parts).replace("+", "%20")


def _hmac_sha256(key: bytes, content: str) -> bytes:
    return hmac.new(key, content.encode("utf-8"), hashlib.sha256).digest()


def _hash_sha256_hex(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def maybe_base64_decode(value: str) -> str:
    """Best-effort decode for base64-encoded secrets.

    Some deployments store SK as base64 to avoid special characters in env files.
    This function tries to decode when the value looks like base64 and the
    decoded output is printable.
    """

    raw = (value or "").strip()
    if not raw:
        return raw
    if len(raw) < 16:
        return raw
    if not re.fullmatch(r"[A-Za-z0-9+/=_-]+", raw):
        return raw

    try:
        padded = raw + "==="  # tolerate missing padding
        decoded = base64.urlsafe_b64decode(padded).decode("utf-8")
        decoded_stripped = decoded.strip()
        if not decoded_stripped:
            return raw
        # Require most characters to be printable ASCII to reduce false decoding.
        printable = sum(1 for ch in decoded_stripped if 32 <= ord(ch) <= 126)
        if printable / max(1, len(decoded_stripped)) < 0.9:
            return raw
        return decoded_stripped
    except Exception:
        return raw


def sign_volc_request(
    *,
    method: str,
    host: str,
    path: str,
    query: dict[str, Any],
    body: str,
    content_type: str,
    access_key_id: str,
    secret_access_key: str,
    region: str,
    service: str,
    now: datetime.datetime | None = None,
) -> dict[str, str]:
    """Generate Signature v4 headers for Volcengine OpenAPI.

    Args:
        method: HTTP method.
        host: Request host (e.g. imagex.volcengineapi.com).
        path: Request path, usually "/".
        query: Query params dict (must include Action/Version).
        body: Raw request body string.
        content_type: Content-Type header value.
        access_key_id: AK.
        secret_access_key: SK (plain, not base64; call maybe_base64_decode first if needed).
        region: Signing region (e.g. cn-north-1).
        service: Signing service name (e.g. imagex).
        now: Optional UTC datetime.

    Returns:
        dict[str, str]: Headers to add (Authorization, X-Date, X-Content-Sha256, Host, Content-Type).
    """

    dt = now or _utc_now()
    x_date = dt.strftime("%Y%m%dT%H%M%SZ")
    short_date = x_date[:8]
    content_sha256 = _hash_sha256_hex(body or "")

    signed_headers_str = ";".join(
        ["content-type", "host", "x-content-sha256", "x-date"]
    )

    canonical_headers = "\n".join(
        [
            f"content-type:{content_type}",
            f"host:{host}",
            f"x-content-sha256:{content_sha256}",
            f"x-date:{x_date}",
        ]
    )

    canonical_request = "\n".join(
        [
            method.upper(),
            path,
            _norm_query(query),
            canonical_headers,
            "",
            signed_headers_str,
            content_sha256,
        ]
    )
    hashed_canonical_request = _hash_sha256_hex(canonical_request)

    credential_scope = "/".join([short_date, region, service, "request"])
    string_to_sign = "\n".join(
        ["HMAC-SHA256", x_date, credential_scope, hashed_canonical_request]
    )

    k_date = _hmac_sha256(secret_access_key.encode("utf-8"), short_date)
    k_region = _hmac_sha256(k_date, region)
    k_service = _hmac_sha256(k_region, service)
    k_signing = _hmac_sha256(k_service, "request")
    signature = _hmac_sha256(k_signing, string_to_sign).hex()

    authorization = (
        "HMAC-SHA256 "
        f"Credential={access_key_id}/{credential_scope}, "
        f"SignedHeaders={signed_headers_str}, "
        f"Signature={signature}"
    )

    return {
        "Host": host,
        "Content-Type": content_type,
        "X-Date": x_date,
        "X-Content-Sha256": content_sha256,
        "Authorization": authorization,
    }

