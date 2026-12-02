"""E1. Live job progress over Server-Sent Events (docs/features/05-platform.md).

``GET /api/v1/jobs/{id}/events`` (``text/event-stream``) pushes the job's state as it
changes, so browsers stop polling every 1.5 s. Polling ``/jobs/{id}`` stays the
contract and the fallback (the Chrome extension's MV3 worker keeps polling).

Wire format (one event per state change; ``data`` is a ``JobStatus`` as JSON):

    retry: 3000
    event: progress      queued / running, with progress + stage (rule 6 semantics)
    event: done          final; data includes the result
    event: failed        final; data includes the plain-language error
    : keepalive          comment every MML_SSE_KEEPALIVE_S so proxies keep the stream open

Design decisions:

* **Workers publish a wake-up, the stream re-reads.** ``jobs._publish`` sends "1" on
  ``job-events:<id>``; the stream then calls ``jobs.get_job`` (one source of truth).
  It re-reads once right after subscribing (closes the snapshot/subscribe race) and
  at least every ``SAFETY_REREAD_S`` (a missed message can only delay, never lose,
  an update).
* **Bounded.** One API process holds a pool thread per open stream (the Redis client
  is synchronous), so streams are capped at ``MML_SSE_MAX_STREAMS`` (503 past it; the
  client polls instead) and closed after ``MML_SSE_MAX_S``.
* **The stream owns its slot.** It counts itself when it starts and releases in its
  ``finally``. (Round 2 reserved the slot in the route; a client that left before the
  first byte meant the generator never started, its ``finally`` never ran, and the slot
  leaked until restart: 20 such disconnects and every stream got 503.) The route only
  checks the count, so the cap is soft: a burst can overshoot it by a stream or two.
* **Rate limit:** the ``poll`` bucket, counted once per connection (in the route).
* No proxy change needed: ``X-Accel-Buffering: no`` turns nginx buffering off for
  this response only.
"""

from __future__ import annotations

import threading
import time
from collections.abc import AsyncIterator

from fastapi import Request
from fastapi.concurrency import run_in_threadpool

from app.core.config import settings
from app.core.errors import AnalysisError, NotFound
from app.core.logging import get_logger
from app.core.metrics import SSE_STREAMS
from app.core.redis import get_redis
from app.schemas import JobStatus
from app.services import jobs

log = get_logger(__name__)

SAFETY_REREAD_S = 5.0
WAIT_S = 1.0  # how long one pubsub wait blocks a pool thread
HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"}
TERMINAL = ("done", "failed")

_lock = threading.Lock()
_open = 0


class StreamsBusy(AnalysisError):
    def __init__(self) -> None:
        super().__init__("Too many live updates are open. Progress will refresh every few seconds instead.", 503,
                         {"Retry-After": "5"})  # fmt: skip


def check_capacity() -> None:
    """503 (the client keeps polling) when the cap is reached. Reserves nothing."""
    if _open >= settings.sse_max_streams:
        raise StreamsBusy()


def _enter() -> None:
    global _open
    with _lock:
        _open += 1
        SSE_STREAMS.set(_open)


def release() -> None:
    global _open
    with _lock:
        _open = max(0, _open - 1)
        SSE_STREAMS.set(_open)


def open_streams() -> int:
    return _open


def format_event(job: JobStatus) -> str:
    name = job.status if job.status in TERMINAL else "progress"
    # exclude_none keeps "progress" events small (no result/error until they exist)
    return f"event: {name}\ndata: {job.model_dump_json(exclude_none=True)}\n\n"


def _fingerprint(job: JobStatus) -> tuple:
    return (job.status, job.progress, job.stage)


async def stream(job_id: str, first: JobStatus, request: Request | None = None) -> AsyncIterator[str]:
    """Yield SSE frames until the job is final, the client leaves, or the time cap passes.

    Counts itself as open from its first step and always releases in ``finally``.
    """
    pubsub = None
    _enter()  # first statement: if the generator never starts, nothing was counted
    try:
        yield "retry: 3000\n\n"
        yield format_event(first)
        if first.status in TERMINAL:
            return
        last = _fingerprint(first)

        pubsub = get_redis().pubsub(ignore_subscribe_messages=True)
        await run_in_threadpool(pubsub.subscribe, jobs.events_channel(job_id))
        started = last_read = last_sent = time.monotonic()
        force = True  # re-read once after subscribing: an update may have landed in between

        while True:
            if request is not None and await request.is_disconnected():
                return
            now = time.monotonic()
            if now - started > settings.sse_max_s:
                return  # the client's EventSource reconnects, or it falls back to polling
            message = None if force else await run_in_threadpool(pubsub.get_message, timeout=WAIT_S)
            now = time.monotonic()
            if force or message is not None or now - last_read >= SAFETY_REREAD_S:
                force, last_read = False, now
                try:
                    job = await run_in_threadpool(jobs.get_job, job_id)
                except NotFound:
                    return  # expired mid-stream: the next poll reports it
                if _fingerprint(job) != last or job.status in TERMINAL:
                    last, last_sent = _fingerprint(job), now
                    yield format_event(job)
                if job.status in TERMINAL:
                    return
            if now - last_sent >= settings.sse_keepalive_s:
                last_sent = now
                yield ": keepalive\n\n"
    finally:
        if pubsub is not None:
            try:
                pubsub.close()
            except Exception:  # noqa: BLE001
                log.warning("sse_pubsub_close_failed", exc_info=True)
        release()
