"""Job state (design doc Section 6): video jobs, and since E4 image/audio jobs from batches and links.

Durable state lives in PostgreSQL (``jobs``); fast-changing progress, stage and
the cancel flag live in a Redis hash ``job:<id>`` so polling every 1.5 s never
hits the database for writes. ``get_job`` overlays Redis on the row.

Status values are exactly the frontend's: queued | running | done | failed.

Features:
* E1: every state change also ``PUBLISH``es on ``job-events:<id>``. The message is
  only a wake-up ("something changed"); the event stream re-reads ``get_job`` so
  there is one source of truth and a lost or forged message can't show wrong data.
* D2: a cache hit creates a job that is already done (``create_cached_job``); the
  Redis hash carries ``cached=1`` so polls and streams report ``details.cached``.
"""

from __future__ import annotations

import time
import uuid
from datetime import UTC, datetime, timedelta
from typing import cast

from sqlalchemy import CursorResult, delete

from app.core.config import settings
from app.core.errors import NotFound
from app.core.logging import get_logger
from app.core.redis import get_redis
from app.db.models import Job
from app.db.session import session_scope
from app.schemas import JobStatus
from app.services import results

log = get_logger(__name__)


def _key(job_id: str) -> str:
    return f"job:{job_id}"


def events_channel(job_id: str) -> str:
    return f"job-events:{job_id}"


def _publish(job_id: str) -> None:
    """E1 wake-up for open event streams. Best effort: polling is the contract and fallback."""
    try:
        get_redis().publish(events_channel(job_id), "1")
    except Exception:  # noqa: BLE001 - never fail a job over a notification
        log.debug("job_event_publish_failed", job_id=job_id, exc_info=True)


def _uuid(value: str) -> uuid.UUID:
    try:
        return uuid.UUID(hex=value)
    except ValueError as exc:
        raise NotFound("Job") from exc


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def create_job() -> tuple[str, str]:
    """Insert a queued job; returns (job_id, pre-allocated analysis_id)."""
    job_id, analysis_id = uuid.uuid4(), uuid.uuid4()
    now = datetime.now(UTC)
    with session_scope() as s:
        s.add(
            Job(
                id=job_id,
                status="queued",
                progress=0.0,
                stage="queued",
                analysis_id=analysis_id,
                created_at=now,
                expires_at=now + timedelta(hours=settings.job_ttl_h),
            )
        )
    get_redis().hset(_key(job_id.hex), mapping={"status": "queued", "progress": 0, "stage": "queued"})
    get_redis().expire(_key(job_id.hex), settings.job_ttl_h * 3600)
    return job_id.hex, analysis_id.hex


def attach_task(job_id: str, task_id: str) -> None:
    with session_scope() as s:
        job = s.get(Job, _uuid(job_id))
        if job:
            job.celery_task_id = task_id


def mark_running(job_id: str, stage: str | None = "frames") -> None:
    """Video starts in ``frames``; an image or audio job (E4) has no stages (``None``)."""
    with session_scope() as s:
        job = s.get(Job, _uuid(job_id))
        if job and job.status == "queued":
            job.status, job.stage, job.started_at = "running", stage, datetime.now(UTC)
    get_redis().hset(_key(job_id), mapping={"status": "running", "stage": stage or ""})
    _publish(job_id)


class ProgressReporter:
    """Writes progress/stage to Redis, throttled to one write per 250 ms."""

    def __init__(self, job_id: str, min_interval_s: float = 0.25):
        self.job_id, self.min_interval_s, self._last = job_id, min_interval_s, 0.0

    def progress(self, value: float) -> None:
        now = time.monotonic()
        if value < 1.0 and now - self._last < self.min_interval_s:
            return
        self._last = now
        get_redis().hset(_key(self.job_id), "progress", str(round(min(max(value, 0.0), 1.0), 3)))
        _publish(self.job_id)  # same 250 ms throttle as the write

    def stage(self, name: str) -> None:
        r = get_redis()
        r.hset(_key(self.job_id), "stage", name)
        if name != "frames":
            r.hset(_key(self.job_id), "progress", "1.0")  # frontend contract: audio/finalising at 1.0
        _publish(self.job_id)

    def cancelled(self) -> bool:
        return get_redis().hget(_key(self.job_id), "cancel") == "1"


def mark_done(job_id: str) -> None:
    with session_scope() as s:
        job = s.get(Job, _uuid(job_id))
        if job:
            job.status, job.progress, job.stage, job.error = "done", 1.0, None, None
            job.finished_at = datetime.now(UTC)
    get_redis().hset(_key(job_id), mapping={"status": "done", "progress": 1.0, "stage": ""})
    _publish(job_id)


def mark_failed(job_id: str, message: str) -> None:
    with session_scope() as s:
        job = s.get(Job, _uuid(job_id))
        if job and job.status != "done":
            job.status, job.error, job.stage = "failed", message, None
            live_progress = cast("str | None", get_redis().hget(_key(job_id), "progress"))
            job.progress = float(live_progress or job.progress or 0.0)
            job.finished_at = datetime.now(UTC)
    get_redis().hset(_key(job_id), mapping={"status": "failed", "stage": ""})
    _publish(job_id)


def create_cached_job(analysis_id: str) -> str:
    """D2: a video job that is done from the start, pointing at an existing analysis."""
    job_id, now = uuid.uuid4(), datetime.now(UTC)
    with session_scope() as s:
        s.add(
            Job(
                id=job_id,
                status="done",
                progress=1.0,
                stage=None,
                analysis_id=uuid.UUID(hex=analysis_id),
                created_at=now,
                started_at=now,
                finished_at=now,
                expires_at=now + timedelta(hours=settings.job_ttl_h),
            )
        )
    r = get_redis()
    r.hset(_key(job_id.hex), mapping={"status": "done", "progress": 1.0, "stage": "", "cached": "1"})
    r.expire(_key(job_id.hex), settings.job_ttl_h * 3600)
    return job_id.hex


def request_cancel(job_id: str) -> str | None:
    """Flag a job for cancellation; returns its Celery task id (to revoke if queued)."""
    with session_scope() as s:
        job = s.get(Job, _uuid(job_id))
        if job is None or _aware(job.expires_at) <= datetime.now(UTC):
            raise NotFound("Job")
        if job.status in ("done", "failed"):
            return None
        get_redis().hset(_key(job_id), "cancel", "1")  # a running task checks this between frames
        was_queued = job.status == "queued"
        if was_queued:
            job.status, job.error, job.stage = "failed", "Cancelled.", None
            job.finished_at = datetime.now(UTC)
        task_id = job.celery_task_id
    # Only after the commit: a reader that sees status=failed in Redis must also find the
    # "Cancelled." message in the row (before, a poll or stream could get "failed" with no error).
    if was_queued:
        get_redis().hset(_key(job_id), mapping={"status": "failed", "stage": ""})
        _publish(job_id)
    return task_id


def get_job(job_id: str) -> JobStatus:
    """PostgreSQL row + live Redis progress; attaches the result when done."""
    with session_scope() as s:
        job = s.get(Job, _uuid(job_id))
        if job is None or _aware(job.expires_at) <= datetime.now(UTC):
            raise NotFound("Job")
        s.expunge(job)

    status, progress, stage = job.status, job.progress, job.stage
    # decode_responses=True: a sync client returns str -> str (redis-py types it as maybe-awaitable)
    live = cast(dict[str, str], get_redis().hgetall(_key(job_id)))
    if status in ("queued", "running") and live:
        status = live.get("status", status)  # type: ignore[assignment]
        progress = float(live.get("progress", progress) or 0.0)
        stage = live.get("stage") or stage

    result = None
    if status == "done":
        try:
            result = results.get_result(job.analysis_id.hex)
            if live.get("cached") == "1":
                result = result.model_copy(update={"details": {**result.details, "cached": True}})
        except NotFound:
            # Result already expired (retention shorter than job TTL is not allowed, but be safe).
            status, job.error = "failed", "The result has expired."
    return JobStatus(
        job_id=job_id,
        status=status,  # type: ignore[arg-type]
        progress=round(progress, 3),
        result=result,
        error=job.error if status == "failed" else None,
        stage=stage if status in ("queued", "running") else None,  # type: ignore[arg-type]
    )


def analysis_id_for(job_id: str) -> str:
    with session_scope() as s:
        job = s.get(Job, _uuid(job_id))
        if job is None:
            raise NotFound("Job")
        return job.analysis_id.hex


def purge_expired() -> int:
    now = datetime.now(UTC)
    with session_scope() as s:
        res = cast(CursorResult, s.execute(delete(Job).where(Job.expires_at <= now)))  # DML -> CursorResult
        return res.rowcount or 0
