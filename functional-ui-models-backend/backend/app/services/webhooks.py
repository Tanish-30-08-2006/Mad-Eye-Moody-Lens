"""E2. Signed webhooks for job completion (docs/features/05-platform.md).

``POST /analyze/video`` takes an optional ``callback_url`` form field, **for API-key clients
only**. When the job ends (``done`` or ``failed``) a maintenance worker POSTs the ``JobStatus``
JSON to that URL, signed so the receiver can tell it came from this server:

    X-MML-Event:     job.done | job.failed
    X-MML-Delivery:  <uuid>                 (same on every retry: receivers de-duplicate on it)
    X-MML-Timestamp: <unix seconds>
    X-MML-Signature: sha256=<hex HMAC-SHA256(secret, "<timestamp>." + body)>

Signing the timestamp with the body (not the body alone, as the design doc first sketched)
lets a receiver refuse replays older than ``MML_WEBHOOK_TIMESTAMP_TOLERANCE_S``.

Keys and privacy
* Each API key has its own secret: ``HMAC(master, "mml-webhook|" + key_id)``, where ``key_id``
  is the rate limiter's HMAC of the key. The *raw* key never leaves the API process; only
  ``key_id`` travels to the worker. The master key is ``MML_WEBHOOK_SECRET`` or, unset, derived
  from ``MML_CLIENT_HASH_SECRET`` under a label of its own (CLAUDE.md: separate keys).
  A client reads its secret from ``GET /api/v1/webhooks/secret`` with its key.
* The callback URL lives only in Celery task messages (the broker drops them once acked):
  never in PostgreSQL, a log line, a metric label or a trace attribute.
* The payload is the job status JSON, which never holds media, file names or IPs.

Delivery (``app.core.fetch.post``): HTTPS on the allowed ports, every resolved address public,
pinned connection, **no redirects**, 5 s timeout, then up to 3 retries with backoff on the
``maintenance`` queue. DNS is checked at submit (fast feedback) *and* at delivery (rebinding).
"""

from __future__ import annotations

import hashlib
import hmac
import time
import uuid
from typing import Any

from app.core import fetch
from app.core.config import settings
from app.core.errors import AnalysisError, NotFound
from app.core.logging import get_logger
from app.core.ratelimit import api_key_id

log = get_logger(__name__)

KEY_LABEL = b"mml-webhook-master-key"
SIGNATURE_HEADER = "X-MML-Signature"
TIMESTAMP_HEADER = "X-MML-Timestamp"
EVENT_HEADER = "X-MML-Event"
DELIVERY_HEADER = "X-MML-Delivery"
SCHEME = "sha256=HMAC-SHA256(secret, timestamp + '.' + body)"
EVENTS = {"done": "job.done", "failed": "job.failed"}
BAD_CALLBACK = "The callback URL must be a public https:// address."


class WebhooksDisabled(AnalysisError):
    def __init__(self) -> None:
        super().__init__("Webhooks are not enabled on this server.", 422)


class WebhookNeedsKey(AnalysisError):
    def __init__(self) -> None:
        super().__init__("Webhooks need an API key (X-API-Key header).", 403)


# ------------------------------------------------------------------ keys
def _master() -> bytes:
    if settings.webhook_secret:
        return settings.webhook_secret.encode()
    return hmac.new(settings.client_hash_secret.encode(), KEY_LABEL, hashlib.sha256).digest()


def secret_for(key_id: str) -> str:
    """The per-key signing secret (hex). Deterministic, so the API and the worker agree."""
    return hmac.new(_master(), b"mml-webhook|" + key_id.encode(), hashlib.sha256).hexdigest()


def secret_for_api_key(api_key: str) -> str:
    return secret_for(api_key_id(api_key))


def sign(secret: str, timestamp: int, body: bytes) -> str:
    mac = hmac.new(secret.encode(), str(timestamp).encode() + b"." + body, hashlib.sha256)
    return "sha256=" + mac.hexdigest()


def verify(
    secret: str, timestamp: str | int, body: bytes, signature: str, now: float | None = None, tolerance: int = 300
) -> bool:
    """What a receiver does (also in the SDK): constant-time compare + replay window."""
    try:
        ts = int(timestamp)
    except (TypeError, ValueError):
        return False
    if abs((time.time() if now is None else now) - ts) > tolerance:
        return False
    return hmac.compare_digest(sign(secret, ts, body), signature)


# ------------------------------------------------------------------ submit (API process)
def prepare(callback_url: str | None, api_key: str | None, has_key: bool) -> dict[str, str] | None:
    """Validate a submitted ``callback_url``; returns the task's ``webhook`` kwarg or None.

    Order: feature flag, then the key (403), then the URL rules and a DNS check (422/403),
    all before the upload is stored, so a refused callback costs no disk or queue slot.
    """
    if callback_url is None or not callback_url.strip():
        return None
    if not settings.webhooks_enabled:
        raise WebhooksDisabled()
    if not has_key or not api_key:
        raise WebhookNeedsKey()
    url = callback_url.strip()
    try:
        fetch.pinned_address(fetch.parse(url), fetch.system_resolver)
    except fetch.LinkRefused as exc:
        # fetch's own messages talk about "links to analyse"; say what's wrong with a callback.
        raise AnalysisError(BAD_CALLBACK, exc.status_code) from None
    return {"url": url, "key_id": api_key_id(api_key)}


def schedule(job_id: str, webhook: dict[str, str] | None) -> None:
    """Enqueue one delivery on ``maintenance``; never fails the job it reports on."""
    if not webhook:
        return
    from app.worker.tasks import deliver_webhook  # noqa: PLC0415 - avoid an import cycle

    try:
        deliver_webhook.apply_async(
            args=[job_id, webhook["url"], webhook["key_id"], uuid.uuid4().hex], queue="maintenance"
        )
    except Exception:  # noqa: BLE001 - broker down: the client can still poll /jobs/{id}
        log.exception("webhook_schedule_failed", job_id=job_id)  # the URL is deliberately not logged


# ------------------------------------------------------------------ deliver (worker)
def payload(job_id: str) -> tuple[str, bytes] | None:
    """(event, body) for a finished job, or None if it is unknown, expired or not final."""
    from app.services import jobs  # noqa: PLC0415 - DB access only in the worker path

    try:
        status = jobs.get_job(job_id)
    except NotFound:
        return None
    if status.status not in EVENTS:
        return None
    return EVENTS[status.status], status.model_dump_json().encode()


def deliver(job_id: str, url: str, key_id: str, delivery_id: str, now: float | None = None) -> int | None:
    """One signed POST. Returns the receiver's status, or None when there's nothing to send.

    Raises ``fetch.LinkFailed`` (retry: network, timeout, non-2xx, redirect) or
    ``fetch.LinkRefused`` (give up: the address is no longer public or no longer allowed).
    """
    found = payload(job_id)
    if found is None:
        return None
    event, body = found
    ts = int(time.time() if now is None else now)
    headers: dict[str, Any] = {
        EVENT_HEADER: event,
        DELIVERY_HEADER: delivery_id,
        TIMESTAMP_HEADER: str(ts),
        SIGNATURE_HEADER: sign(secret_for(key_id), ts, body),
    }
    return fetch.post(url, body, headers, timeout=settings.webhook_timeout_s)
