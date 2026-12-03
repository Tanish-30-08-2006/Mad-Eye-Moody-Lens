"""API-side dispatch: capacity checks, enqueue, and the synchronous wait.

The API never runs a model. For image/audio it stores the upload, enqueues
``mml.analyze_fast`` and waits (in the thread pool) for up to
``MML_SYNC_TIMEOUT_S``; for video it creates a job and returns 202 at once.

D2: both paths first ask the content-hash cache. A hit returns the
stored result (video: a job that is already done) and deletes the temp upload
without storing or enqueueing anything.
"""

from __future__ import annotations

import os
import uuid
from typing import cast

from celery.exceptions import TimeoutError as CeleryTimeout

from app.core import tracing
from app.core.config import settings
from app.core.errors import AnalysisError, AnalysisTimeout, NotReady, QueueFull, Shedding
from app.core.logging import get_logger, request_id_var
from app.core.metrics import QUEUE_DEPTH, WORKERS_READY
from app.core.redis import get_redis
from app.core.storage import get_storage, new_upload_key
from app.core.uploads import SavedUpload, file_sha256
from app.detectors.ssl_audio import SSL_AUDIO_QUEUE
from app.schemas import AnalysisResult, JobStatus
from app.services import cache, heartbeat, jobs, webhooks

log = get_logger(__name__)

FAST, VIDEO = "inference.fast", "inference.video"


def queue_depth(queue: str) -> int:
    """Pending tasks in a Celery queue (Redis broker keeps each queue as a list)."""
    try:
        depth = int(cast(int, get_redis().llen(queue)))  # sync client
    except Exception:  # noqa: BLE001
        depth = 0
    QUEUE_DEPTH.labels(queue).set(depth)
    return depth


KNOWN_QUEUES = (FAST, VIDEO, "maintenance")


def refresh_gauges() -> dict[str, int]:
    """Set worker and queue gauges for EVERY known queue (0 when no worker serves it).

    Called at scrape time by /metrics (E7). Earlier, these gauges changed only
    when an upload arrived, and a queue whose workers all died was never set back to 0: with
    no traffic a "worker missing" alert could never fire on a frozen value.
    """
    ready = heartbeat.ready_queues()
    for q in KNOWN_QUEUES:
        WORKERS_READY.labels(q).set(ready.get(q, 0))
        queue_depth(q)  # sets QUEUE_DEPTH
    return ready


def ensure_capacity(queue: str, anonymous: bool = False) -> None:
    """503 before we accept work nobody can do (no worker) or too much of it.

    E8: ``anonymous`` callers of the video queue are shed first, at
    ``MML_ANON_VIDEO_SHED_FRACTION`` of the cap, so API-key clients keep working while
    the queue drains. In-process callers that don't pass ``anonymous`` are not shed.
    """
    if queue == SSL_AUDIO_QUEUE:
        if not settings.ssl_audio_enabled:
            raise AnalysisError("SSL audio analysis is disabled.", 404)
        workers = [w for w in heartbeat.live_workers() if queue in w.get("queues", [])]
        if not workers:
            raise AnalysisError("SSL audio worker is unavailable.", 503)
        if not any(w.get("models", {}).get("audio_ssl", {}).get("loaded") for w in workers):
            raise AnalysisError("SSL audio model is still loading.", 503)
    ready = refresh_gauges()
    if queue == SSL_AUDIO_QUEUE:
        ready.update(heartbeat.ready_queues(include_ssl_audio=True))
    if ready.get(queue, 0) == 0:
        raise NotReady()
    depth = queue_depth(queue)
    if depth >= settings.max_queue_depth:
        raise QueueFull()
    if anonymous and queue == VIDEO and depth >= settings.anon_video_shed_fraction * settings.max_queue_depth:
        raise Shedding()


def _cache_key(saved: SavedUpload) -> str | None:
    if not settings.result_cache_enabled:
        return None
    return cache.cache_key(saved.kind, saved.sha256 or file_sha256(saved.path))


def _discard(saved: SavedUpload) -> None:
    """Cache hit: the upload is never stored (privacy rule: no media survives the request)."""
    if os.path.exists(saved.path):
        os.remove(saved.path)


def run_fast(saved: SavedUpload, *, ssl_audio: bool = False) -> AnalysisResult:
    """Store, enqueue and wait for an image/audio analysis (or return the cached result)."""
    from app.worker.tasks import analyze_fast  # noqa: PLC0415 – avoid importing Celery at module load

    with tracing.span("enqueue", **{"mml.media_type": saved.kind, "mml.queue": SSL_AUDIO_QUEUE if ssl_audio else FAST}) as sp:
        cache_key = None if ssl_audio else _cache_key(saved)
        if cache_key and (hit := cache.lookup(saved.kind, cache_key)) is not None:
            sp.set(**{"mml.cache": "hit", "mml.analysis_id": hit.analysis_id})
            _discard(saved)
            return hit
        key, analysis_id = new_upload_key(), uuid.uuid4().hex
        sp.set(**{"mml.cache": "miss", "mml.analysis_id": analysis_id})
        get_storage().put_file(key, saved.path)
        async_result = analyze_fast.apply_async(
            args=[saved.kind, key, analysis_id, request_id_var.get()],
            kwargs={"cache_key": cache_key, "trace": tracing.inject(), "ssl_audio": ssl_audio},
            queue=SSL_AUDIO_QUEUE if ssl_audio else FAST,
        )
    try:
        payload = async_result.get(timeout=settings.sync_timeout_s, propagate=True, disable_sync_subtasks=False)
    except CeleryTimeout as exc:
        async_result.revoke()
        get_storage().delete(key)  # the task may never run; do not wait for the sweep
        raise AnalysisTimeout() from exc
    async_result.forget()  # the result is now in PostgreSQL; free the Redis result key

    if not payload.get("ok"):
        raise AnalysisError(payload.get("error", "Analysis failed."), int(payload.get("status", 500)))
    return AnalysisResult.model_validate(payload["result"])


def queue_for(kind: str) -> str:
    return VIDEO if kind == "video" else FAST


def start_job(saved: SavedUpload, webhook: dict[str, str] | None = None) -> JobStatus:
    """Create a job, store the upload, enqueue; the client polls /jobs/{id}.

    Video goes to ``inference.video``; since E4, an image or audio file can be a job too
    (batch items, fetched links): same pipeline on ``inference.fast``, nobody waiting.
    A cache hit is a job that is already done (and its E2 webhook is sent at once).
    """
    from app.worker.tasks import analyze_fast_job, analyze_video  # noqa: PLC0415

    cache_key = _cache_key(saved)
    if cache_key and (hit := cache.lookup(saved.kind, cache_key)) is not None:
        _discard(saved)
        cached_id = jobs.create_cached_job(hit.analysis_id)
        webhooks.schedule(cached_id, webhook)
        return jobs.get_job(cached_id)

    key = new_upload_key()
    get_storage().put_file(key, saved.path)
    job_id, analysis_id = jobs.create_job()
    task_id = f"{saved.kind}-{job_id}"
    jobs.attach_task(job_id, task_id)
    queue = queue_for(saved.kind)
    args = [job_id, key, analysis_id, request_id_var.get()]
    task = analyze_video if saved.kind == "video" else analyze_fast_job
    if saved.kind != "video":
        args.insert(0, saved.kind)
    with tracing.span("enqueue", **{"mml.media_type": saved.kind, "mml.queue": queue, "mml.job_id": job_id}):
        task.apply_async(
            args=args,
            # E2: the callback rides in the task message only (never the DB); video jobs only.
            kwargs={"cache_key": cache_key, "trace": tracing.inject(), **({"webhook": webhook} if webhook else {})},
            queue=queue,
            task_id=task_id,
        )
    return jobs.get_job(job_id)


def start_video(saved: SavedUpload, webhook: dict[str, str] | None = None) -> JobStatus:
    """POST /analyze/video: a video job, optionally with an E2 webhook."""
    return start_job(saved, webhook)


def cancel_job(job_id: str) -> None:
    from app.worker.celery_app import celery_app  # noqa: PLC0415

    task_id = jobs.request_cancel(job_id)
    if task_id:
        # Queued: never starts. Running: the task sees the cancel flag between frames.
        celery_app.control.revoke(task_id)
