"""Verify Mad-Eye Moody Lens webhook deliveries (API 1.5, E2). Standard library only.

A server with ``MML_WEBHOOKS_ENABLED`` POSTs the final ``JobStatus`` of a video job to the
``callback_url`` you gave :meth:`MoodyLensClient.start_video`. Check every delivery before
trusting it::

    secret = client.webhook_secret()["secret"]          # once; specific to your API key
    job = parse_webhook(request_body, request_headers, secret)   # raises InvalidWebhook

The signature is ``sha256=HMAC-SHA256(secret, timestamp + "." + body)``. The timestamp is
signed too, so a captured delivery can't be replayed after ``tolerance_s``. Deliveries are
retried with the same ``X-MML-Delivery`` id: de-duplicate on it.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from collections.abc import Mapping
from typing import cast

from mml_sdk.types import JobStatus

SIGNATURE_HEADER = "X-MML-Signature"
TIMESTAMP_HEADER = "X-MML-Timestamp"
EVENT_HEADER = "X-MML-Event"
DELIVERY_HEADER = "X-MML-Delivery"


class InvalidWebhook(ValueError):
    """The delivery is unsigned, wrongly signed, too old, or not a job status."""


def signature(secret: str, timestamp: int, body: bytes) -> str:
    mac = hmac.new(secret.encode(), str(timestamp).encode() + b"." + body, hashlib.sha256)
    return "sha256=" + mac.hexdigest()


def verify_webhook(
    secret: str,
    body: bytes,
    timestamp: str | int | None,
    sig: str | None,
    *,
    tolerance_s: int = 300,
    now: float | None = None,
) -> bool:
    """True only for an untampered delivery signed with ``secret`` within ``tolerance_s``."""
    if not secret or not sig or not sig.isascii() or timestamp is None:
        return False
    try:
        ts = int(timestamp)
    except (TypeError, ValueError):
        return False
    if abs((time.time() if now is None else now) - ts) > tolerance_s:
        return False
    return hmac.compare_digest(signature(secret, ts, body), sig)


def parse_webhook(
    body: bytes, headers: Mapping[str, str], secret: str, *, tolerance_s: int = 300, now: float | None = None
) -> JobStatus:
    """Verify, then decode the delivered job status. Header names are case-insensitive."""
    lower = {k.lower(): v for k, v in headers.items()}
    if not verify_webhook(
        secret,
        body,
        lower.get(TIMESTAMP_HEADER.lower()),
        lower.get(SIGNATURE_HEADER.lower()),
        tolerance_s=tolerance_s,
        now=now,
    ):
        raise InvalidWebhook("The webhook signature is missing, wrong or too old.")
    try:
        job = json.loads(body)
    except (ValueError, UnicodeDecodeError) as exc:
        raise InvalidWebhook("The webhook body is not JSON.") from exc
    if not isinstance(job, dict) or "job_id" not in job or "status" not in job:
        raise InvalidWebhook("The webhook body is not a job status.")
    return cast(JobStatus, job)
