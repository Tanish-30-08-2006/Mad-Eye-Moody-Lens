"""Celery tasks: the only code that touches uploads after the API stores them.

Contract with the API
    analyze_fast  -> {"ok": True, "result": AnalysisResult}  or
                     {"ok": False, "error": <user message>, "status": <http code>}
                     (errors travel as data, not pickled exceptions, so the API
                     can return the exact status code and message)
    analyze_video, analyze_fast_job (E4: image/audio from batches and links)
                  -> write job state to Redis/PostgreSQL; the client polls.
    deliver_webhook (E2, maintenance queue) -> {"ok", "outcome", "status"?}: one signed POST
                  of a finished job's status; retried with backoff, never re-runs analysis.

Retries happen only for infrastructure failures (Redis, database, storage);
an ``AnalysisError`` or a timeout never retries. The upload is deleted when
the task finishes for good – success, user error or final failure – never
before a retry that still needs it.
"""

from __future__ import annotations

import os
import uuid
from typing import Any

import redis
from celery.exceptions import SoftTimeLimitExceeded
from sqlalchemy.exc import OperationalError

from app.core import tracing
from app.core.config import settings
from app.core.errors import INTERNAL_ERROR_MESSAGE, AnalysisError, Cancelled
from app.core.fetch import LinkFailed, LinkRefused
from app.core.logging import bind_context, clear_context, get_logger
from app.core.metrics import FAILURES, VERDICTS, WEBHOOKS
from app.core.storage import get_storage
from app.services import analytics, cache, jobs, monitoring, results, webhooks
from app.services.pipelines import RUNNERS, run_audio
from app.worker.celery_app import celery_app

log = get_logger(__name__)

# Failures worth retrying: the same input will very likely succeed next time.
RETRYABLE = (redis.ConnectionError, redis.TimeoutError, OperationalError, ConnectionError)
RETRY_COUNTDOWNS = (5, 20)


def _local_copy(upload_key: str) -> str:
    os.makedirs(settings.tmp_dir, exist_ok=True)
    path = os.path.join(settings.tmp_dir, f"work-{uuid.uuid4().hex}")
    get_storage().get_to_file(upload_key, path)
    return path


def _cleanup(upload_key: str, local_path: str | None) -> None:
    """Privacy guarantee: no media survives the task (design doc Section 7)."""
    try:
        get_storage().delete(upload_key)
    except Exception:  # noqa: BLE001 – the hourly sweep is the safety net
        log.warning("upload_delete_failed", exc_info=True)
    if local_path:
        for p in (local_path, local_path + ".wav"):
            if os.path.exists(p):
                os.remove(p)


def _final_attempt(task: Any) -> bool:
    return task.request.retries >= len(RETRY_COUNTDOWNS)


# --------------------------------------------------------------------- fast
@celery_app.task(
    name="mml.analyze_fast",
    bind=True,
    soft_time_limit=settings.fast_soft_time_limit_s,
    time_limit=settings.fast_time_limit_s,
)
def analyze_fast(
    self,
    media_type: str,
    upload_key: str,
    analysis_id: str,
    request_id: str | None = None,
    cache_key: str | None = None,
    trace: dict | None = None,
    *,
    ssl_audio: bool = False,
) -> dict:
    """Image or audio analysis; the API waits on this result (≤ MML_SYNC_TIMEOUT_S)."""
    bind_context(request_id=request_id, analysis_id=analysis_id, media_type=media_type)
    local: str | None = None
    finished = True
    try:
        local = _local_copy(upload_key)
        with tracing.task_span(
            "task.analyze_fast", trace, **{"mml.media_type": media_type, "mml.analysis_id": analysis_id}
        ) as sp:
            out = run_audio(local, analysis_id, ssl_audio=True) if ssl_audio else RUNNERS[media_type](local, analysis_id)
            sp.set(**{"mml.verdict": out.result.verdict})
            with tracing.span("store"):
                results.save_output(out)
            monitoring.record(out.result)  # C5: day-level counts only; never fails the analysis
        cache.remember(cache_key, analysis_id)  # D2: only after the result is safely stored
        VERDICTS.labels(media_type, out.result.verdict).inc()
        log.info("analysis_done", verdict=out.result.verdict, ms=out.result.processing_ms, explained=len(out.heatmaps))
        return {"ok": True, "result": out.result.model_dump(mode="json")}
    except AnalysisError as exc:
        FAILURES.labels(media_type, "user_error").inc()
        return {"ok": False, "error": exc.message, "status": exc.status_code}
    except SoftTimeLimitExceeded:
        FAILURES.labels(media_type, "timeout").inc()
        return {"ok": False, "error": "The analysis took too long. Try a smaller file.", "status": 504}
    except RETRYABLE as exc:
        if not _final_attempt(self):
            finished = False
            raise self.retry(exc=exc, countdown=RETRY_COUNTDOWNS[self.request.retries]) from exc
        FAILURES.labels(media_type, "infrastructure").inc()
        log.exception("analysis_failed_infrastructure")
        return {"ok": False, "error": INTERNAL_ERROR_MESSAGE, "status": 500}
    except Exception:
        FAILURES.labels(media_type, "internal").inc()
        log.exception("analysis_failed")
        return {"ok": False, "error": INTERNAL_ERROR_MESSAGE, "status": 500}
    finally:
        if finished:
            _cleanup(upload_key, local)
        elif local and os.path.exists(local):
            os.remove(local)  # keep the stored upload for the retry, drop the local copy
        clear_context()


# --------------------------------------------------------------------- jobs
TIMEOUT_MESSAGE = {
    "video": "The analysis took too long. Try a shorter video.",
    "image": "The analysis took too long. Try a smaller file.",
    "audio": "The analysis took too long. Try a shorter clip.",
}


@celery_app.task(
    name="mml.analyze_video",
    bind=True,
    soft_time_limit=settings.video_soft_time_limit_s,
    time_limit=settings.video_time_limit_s,
)
def analyze_video(
    self,
    job_id: str,
    upload_key: str,
    analysis_id: str,
    request_id: str | None = None,
    cache_key: str | None = None,
    trace: dict | None = None,
    webhook: dict | None = None,
) -> None:
    """Video job: frames (progress 0 -> 1), audio track, Grad-CAM, then done (+ E2 webhook)."""
    _run_job(self, "video", job_id, upload_key, analysis_id, request_id, cache_key, trace, webhook)


@celery_app.task(
    name="mml.analyze_fast_job",
    bind=True,
    soft_time_limit=settings.fast_soft_time_limit_s,
    time_limit=settings.fast_time_limit_s,
)
def analyze_fast_job(
    self,
    media_type: str,
    job_id: str,
    upload_key: str,
    analysis_id: str,
    request_id: str | None = None,
    cache_key: str | None = None,
    trace: dict | None = None,
) -> None:
    """E4: an image or audio analysis tracked as a job (batch items, fetched links).

    Same pipeline and fast queue as ``analyze_fast``; nobody waits on the task result,
    so the outcome goes to the job row like a video's.
    """
    _run_job(self, media_type, job_id, upload_key, analysis_id, request_id, cache_key, trace)


def _run_job(
    task: Any,
    media_type: str,
    job_id: str,
    upload_key: str,
    analysis_id: str,
    request_id: str | None,
    cache_key: str | None,
    trace: dict | None,
    webhook: dict | None = None,
) -> None:
    """Shared job lifecycle: cancel check, running, pipeline, store, done or failed; cleanup."""
    bind_context(request_id=request_id, job_id=job_id, analysis_id=analysis_id, media_type=media_type)
    video = media_type == "video"
    local: str | None = None
    finished = True
    reporter = jobs.ProgressReporter(job_id)
    try:
        if reporter.cancelled():
            raise Cancelled()
        jobs.mark_running(job_id, stage="frames" if video else None)
        local = _local_copy(upload_key)
        with tracing.task_span(
            "task.analyze_video" if video else "task.analyze_fast_job",
            trace,
            **{"mml.media_type": media_type, "mml.job_id": job_id, "mml.analysis_id": analysis_id},
        ) as sp:
            if video:
                out = RUNNERS["video"](
                    local, analysis_id, progress=reporter.progress, stage=reporter.stage, cancelled=reporter.cancelled
                )
            else:
                out = RUNNERS[media_type](local, analysis_id)
            sp.set(**{"mml.verdict": out.result.verdict})
            with tracing.span("store"):
                results.save_output(out)
            monitoring.record(out.result)  # C5: day-level counts only; never fails the analysis
        cache.remember(cache_key, analysis_id)
        jobs.mark_done(job_id)
        VERDICTS.labels(media_type, out.result.verdict).inc()
        log.info("analysis_done", verdict=out.result.verdict, ms=out.result.processing_ms, explained=len(out.heatmaps))
    except Cancelled:
        FAILURES.labels(media_type, "cancelled").inc()
        jobs.mark_failed(job_id, "Cancelled.")
    except AnalysisError as exc:
        FAILURES.labels(media_type, "user_error").inc()
        jobs.mark_failed(job_id, exc.message)
    except SoftTimeLimitExceeded:
        FAILURES.labels(media_type, "timeout").inc()
        jobs.mark_failed(job_id, TIMEOUT_MESSAGE[media_type])
    except RETRYABLE as exc:
        if not _final_attempt(task):
            finished = False
            raise task.retry(exc=exc, countdown=RETRY_COUNTDOWNS[task.request.retries]) from exc
        FAILURES.labels(media_type, "infrastructure").inc()
        log.exception("analysis_failed_infrastructure")
        _safe_fail(job_id)
    except Exception:
        FAILURES.labels(media_type, "internal").inc()
        log.exception("analysis_failed")
        _safe_fail(job_id)
    finally:
        if finished:
            _cleanup(upload_key, local)
            # E2: the job is final (done or failed); a retry that will run again must not notify.
            webhooks.schedule(job_id, webhook)
        elif local and os.path.exists(local):
            os.remove(local)
        clear_context()


def _safe_fail(job_id: str) -> None:
    try:
        jobs.mark_failed(job_id, INTERNAL_ERROR_MESSAGE)
    except Exception:  # noqa: BLE001 – database down: the job expires on its own
        log.exception("mark_failed_failed")


# -------------------------------------------------------------- E2 webhooks
@celery_app.task(name="mml.deliver_webhook", bind=True, max_retries=len(settings.webhook_retry_countdowns))
def deliver_webhook(self: Any, job_id: str, url: str, key_id: str, delivery_id: str) -> dict:
    """One signed POST of a finished job; errors are data, and the URL never reaches a log.

    Retried (same ``delivery_id``) on network errors, timeouts, redirects and non-2xx replies.
    Not retried when the address is refused at delivery (DNS now points somewhere private).
    """
    bind_context(job_id=job_id, delivery_id=delivery_id)
    try:
        status = webhooks.deliver(job_id, url, key_id, delivery_id)
    except LinkRefused:
        WEBHOOKS.labels("refused").inc()
        log.warning("webhook_refused")
        return {"ok": False, "outcome": "refused"}
    except LinkFailed as exc:
        if self.request.retries < len(settings.webhook_retry_countdowns):
            WEBHOOKS.labels("retry").inc()
            log.info("webhook_retry", attempt=self.request.retries + 1, reason=exc.message)
            # exc=None: the retry carries no exception text, so nothing about the receiver is pickled.
            raise self.retry(countdown=settings.webhook_retry_countdowns[self.request.retries]) from None
        WEBHOOKS.labels("failed").inc()
        log.warning("webhook_failed", reason=exc.message)
        return {"ok": False, "outcome": "failed"}
    finally:
        clear_context()
    if status is None:
        WEBHOOKS.labels("skipped").inc()
        return {"ok": False, "outcome": "skipped"}  # job expired before delivery: nothing to say
    WEBHOOKS.labels("delivered").inc()
    log.info("webhook_delivered", status=status)
    return {"ok": True, "outcome": "delivered", "status": status}


# -------------------------------------------------------------- maintenance
@celery_app.task(name="mml.purge_expired")
def purge_expired() -> dict:
    """Hourly: expired analyses (+ heatmaps), jobs, sessions; stale uploads; E6 analytics rollup."""
    removed = {
        "analyses": results.purge_expired(),
        "jobs": jobs.purge_expired(),
        "stale_uploads": get_storage().sweep_older_than("uploads/", 3600),
        "analytics_rows": analytics.rollup(),  # E6: yesterday + today's counts into daily_stats
    }
    log.info("retention_sweep", **removed)
    return removed
