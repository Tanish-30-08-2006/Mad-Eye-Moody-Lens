"""Fixed-window rate limiting in Redis (design doc Section 8).

Clients are identified by an HMAC of their IP (or of their API key), never
the raw value, and counters expire with their window, so nothing about a
client outlives a few minutes.

| bucket | anonymous    | with X-API-Key |
| fast   | 30 / minute  | 120 / minute   |
| video  | 5 / 10 min   | 30 / 10 min    |
| poll   | 120 / minute | 600 / minute   |
| url    | 10 / 10 min  | 60 / 10 min    |

A batch (E4) counts once per item against the item's bucket (``cost``), so batching is no
way around the limits.
"""

from __future__ import annotations

import hashlib
import hmac
import math
import time
from dataclasses import dataclass
from typing import cast

from fastapi import Request

from app.core.config import settings
from app.core.errors import InvalidApiKey, RateLimited
from app.core.metrics import RATE_LIMITED
from app.core.redis import get_redis


@dataclass(frozen=True)
class Limit:
    anonymous: int
    with_key: int
    window_s: int


def _limits() -> dict[str, Limit]:
    return {
        "fast": Limit(settings.rl_fast_per_min, settings.rl_fast_per_min_key, 60),
        "video": Limit(settings.rl_video_per_10min, settings.rl_video_per_10min_key, 600),
        "poll": Limit(settings.rl_poll_per_min, settings.rl_poll_per_min_key, 60),
        "url": Limit(settings.rl_url_per_10min, settings.rl_url_per_10min_key, 600),
    }


def _digest(value: str) -> str:
    return hmac.new(settings.client_hash_secret.encode(), value.encode(), hashlib.sha256).hexdigest()[:24]


def api_key_id(key: str) -> str:
    """Stable, non-reversible id of an API key (the rate-limit bucket id without its "k:" prefix).

    E2 derives each key's webhook secret from this, so the raw key never leaves the API process.
    """
    return _digest(key)


def valid_api_key(key: str | None) -> bool:
    """Constant-time check against every configured key.

    ``key in settings.api_keys`` compares strings with ``==``, which stops at the first
    differing character, so response timing could reveal how much of a guessed key is
    right. ``hmac.compare_digest`` takes the same time whatever matches, and every key is
    checked (no early exit) so the position of a matching key isn't revealed either.
    """
    if not key:
        return False
    candidate = key.encode()
    found = False
    for configured in settings.api_keys:
        found |= hmac.compare_digest(candidate, configured.encode())
    return found


@dataclass(frozen=True)
class Client:
    id: str  # "k:<hmac of key>" or "ip:<hmac of ip>"
    keyed: bool = False  # presented a valid X-API-Key


def resolve_client(request: Request) -> Client:
    """Who is calling, resolved once per request (``request.state``).

    A presented ``X-API-Key`` must be one of ``MML_API_KEYS``; otherwise the request is refused
    with 401 rather than served as anonymous, so a removed key stops working instead of quietly
    falling back to the anonymous limits.
    """
    cached = getattr(request.state, "mml_client", None)
    if cached is not None:
        return cast(Client, cached)
    key = request.headers.get("x-api-key")
    if key:
        if not valid_api_key(key):
            raise InvalidApiKey()
        client = Client("k:" + _digest(key), keyed=True)
    else:
        client = Client(_ip_identity(request))
    request.state.mml_client = client
    return client


def client_identity(request: Request) -> tuple[str, bool]:
    """Return (hashed client id, has_valid_api_key). Raises 401 for an invalid key."""
    client = resolve_client(request)
    return client.id, client.keyed


def _ip_identity(request: Request) -> str:
    peer = request.client.host if request.client else "unknown"
    if settings.client_ip_header:
        # Hosted behind a proxy that sets a trusted header (Render: true-client-ip). Never fall
        # back to X-Forwarded-For there: its first hop is whatever the client sent.
        ip = request.headers.get(settings.client_ip_header, "").strip() or peer
    else:
        # Behind the laptop's nginx, which overwrites X-Forwarded-For with the real peer.
        ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or peer
    return "ip:" + _digest(ip)


def check_rate_limit(request: Request, bucket: str, cost: int = 1) -> None:
    """Raise RateLimited (429 + Retry-After) when the client exceeds its window.

    ``cost`` > 1 spends several slots at once (a batch); refused requests still spend them,
    as single requests do, so hammering a full window never helps.
    """
    caller = resolve_client(request)  # a wrong key is refused (401) even when rate limits are off
    if not settings.rate_limit_enabled or cost <= 0:
        return
    limit = _limits()[bucket]
    client, keyed = caller.id, caller.keyed
    allowed = limit.with_key if keyed else limit.anonymous
    now = time.time()
    window = int(now // limit.window_s)
    redis_key = f"rl:{bucket}:{client}:{window}"
    r = get_redis()
    pipe = r.pipeline()
    pipe.incrby(redis_key, cost)
    pipe.expire(redis_key, limit.window_s + 5)
    count, _ = pipe.execute()
    if int(count) > allowed:
        RATE_LIMITED.labels(bucket).inc()
        retry_after = max(1, math.ceil((window + 1) * limit.window_s - now))
        raise RateLimited(retry_after)
