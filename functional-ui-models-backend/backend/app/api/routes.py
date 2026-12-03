"""HTTP routes under ``/api/v1`` (design doc Section 4).

The first six endpoints are the frontend contract and behave exactly as in
Sprint 2. ``/ready``, ``/analyses/{id}``, ``/analyses/{id}/explanation``,
``DELETE /jobs/{id}`` and ``/metrics`` are additive, as are the feature
``/analyses/{id}/forensics`` (API 1.2), the B4 receipt endpoints (API 1.3), and E4's
``/analyze/batch``, ``/batches/{id}``, ``/analyze/url`` and ``/features`` (API 1.4), and
E2's optional ``callback_url`` on ``/analyze/video`` plus ``/webhooks/secret`` (API 1.5).

Blocking work (database, Redis, waiting on Celery) runs in the thread pool so
the event loop only ever streams uploads.
"""

from __future__ import annotations

import os
from typing import Any

from fastapi import APIRouter, File, Form, Header, HTTPException, Request, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, StreamingResponse
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from pydantic import ValidationError

from app.core import fetch, web_models
from app.core.config import settings
from app.core.errors import AnalysisError
from app.core.logging import bind_context, get_logger
from app.core.ratelimit import check_rate_limit, client_identity, resolve_client
from app.core.redis import get_redis
from app.core.storage import get_storage
from app.core.uploads import CHUNK, peek_kind, save_upload, save_upload_any, validate_saved
from app.db.session import db_healthy
from app.detectors.ssl_audio import SSL_AUDIO_QUEUE
from app.preprocessing.media import probe
from app.schemas import (
    API_VERSION,
    AnalysisResult,
    AudioExplanation,
    BatchStatus,
    BitMindVideoJobStatus,
    BrowserModel,
    DuplicateCompareResponse,
    ErrorBody,
    Explanation,
    Features,
    ForensicsView,
    JobStatus,
    ModelInfo,
    Receipt,
    ReceiptCheck,
    UrlRequest,
    WebhookSecret,
)
from app.services import (
    batches,
    bitmind,
    dispatch,
    duplicate_detector,
    events,
    heartbeat,
    jobs,
    monitoring,
    receipts,
    results,
    webhooks,
    zerotrue_audio,
)

router = APIRouter(prefix="/api/v1")
log = get_logger(__name__)

ERRORS: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorBody},
    413: {"model": ErrorBody},
    415: {"model": ErrorBody},
    422: {"model": ErrorBody},
    429: {"model": ErrorBody},
    503: {"model": ErrorBody},
    504: {"model": ErrorBody},
}


# ------------------------------------------------------------------- health
@router.get("/health", tags=["ops"])
def health() -> dict:
    """Liveness: the API process answers (container restart probe)."""
    return {"status": "ok"}


@router.get("/ready", tags=["ops"], responses={503: {"model": ErrorBody}})
def ready() -> JSONResponse:
    """Readiness: database, Redis, storage, and a worker with models loaded per queue."""
    checks: dict[str, object] = {"database": db_healthy(), "storage": get_storage().healthy()}
    try:
        checks["redis"] = bool(get_redis().ping())
        queues = heartbeat.ready_queues()
    except Exception:  # noqa: BLE001
        checks["redis"], queues = False, {}
    checks["workers"] = queues
    ok = (
        all(v is True for k, v in checks.items() if k != "workers")
        and bool(queues)
        and all(n > 0 for n in queues.values())
    )
    if ok:
        return JSONResponse({"status": "ready", "checks": checks})
    return JSONResponse({"error": "The service is not ready yet.", "checks": checks}, status_code=503)


@router.get("/features", response_model=Features, tags=["ops"])
def features() -> Features:
    """What this deployment allows (E4), so clients only offer what will work."""
    return Features(
        api_version=API_VERSION,
        url_analysis=settings.url_fetch_enabled,
        batch_max=settings.batch_max,
        aggregation=settings.aggregation,
        max_mb={kind: settings.max_mb(kind) for kind in ("image", "audio", "video")},
        webhooks=settings.webhooks_enabled,
        browser_model=BrowserModel(**bm) if (bm := web_models.browser_model()) else None,
    )


@router.get("/models", response_model=list[ModelInfo], tags=["models"])
def list_models() -> list[dict]:
    """Model names and load state, built from worker heartbeats."""
    return heartbeat.models_view()


@router.get("/metrics", include_in_schema=False)
def metrics() -> Response:
    """Prometheus scrape endpoint; nginx blocks it from the outside, MML_METRICS_ENABLED=false hides it."""
    if not settings.metrics_enabled:
        raise HTTPException(status_code=404, detail="Not Found")
    try:
        dispatch.refresh_gauges()  # E7: current worker/queue state, not the last upload's
    except Exception:  # noqa: BLE001 - Redis down: still serve the other metrics
        log.warning("metrics_gauge_refresh_failed", exc_info=True)
    try:
        monitoring.refresh_gauges()  # C5: drift and uncertain-rate gauges from the day counts
    except Exception:  # noqa: BLE001 - same: monitoring must never break the scrape
        log.warning("monitoring_gauge_refresh_failed", exc_info=True)
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)


# ----------------------------------------------------------------- analysis
async def _analyse_sync(request: Request, file: UploadFile, kind: str, *, ssl_audio: bool = False) -> AnalysisResult:
    await run_in_threadpool(check_rate_limit, request, "fast")
    await run_in_threadpool(dispatch.ensure_capacity, SSL_AUDIO_QUEUE if ssl_audio else dispatch.FAST)
    saved = await save_upload(file, kind)
    bind_context(media_type=kind)
    if ssl_audio:
        try:
            info = await run_in_threadpool(probe, saved.path)
            if info is None or info.duration_s is None or not 0 < info.duration_s <= settings.ssl_audio_max_seconds:
                raise AnalysisError(
                    f"SSL audio requires a readable clip up to {settings.ssl_audio_max_seconds:g} seconds.", 422
                )
            return await run_in_threadpool(dispatch.run_fast, saved, ssl_audio=True)
        finally:
            if os.path.exists(saved.path):
                os.remove(saved.path)
    return await run_in_threadpool(dispatch.run_fast, saved)


@router.post("/analyze/image", response_model=AnalysisResult, tags=["analysis"], responses=ERRORS)
async def analyze_image(request: Request, file: UploadFile = File(...)) -> AnalysisResult:
    """AI-generated image check, plus the face check when a face is found."""
    return await _analyse_sync(request, file, "image")


@router.post("/analyze/audio", response_model=AnalysisResult, tags=["analysis"], responses=ERRORS)
async def analyze_audio(request: Request, file: UploadFile = File(...)) -> AnalysisResult:
    """Windowed synthetic-speech check (4 s windows)."""
    return await _analyse_sync(request, file, "audio")


def _validate_provider_key(raw_key: str, provider: str) -> str:
    key = raw_key.strip()
    if not key or len(key) > 512 or "\n" in key or "\r" in key:
        raise AnalysisError(f"Enter a valid {provider} API key.", 422)
    return key


@router.post("/analyze/image/bitmind", tags=["analysis"], responses=ERRORS)
async def analyze_image_bitmind(
    request: Request, file: UploadFile = File(...), x_bitmind_key: str = Header(default="")
) -> dict:
    """Send a user-selected image and per-request key to BitMind Oracle."""
    key = _validate_provider_key(x_bitmind_key, "BitMind")
    await run_in_threadpool(check_rate_limit, request, "fast")
    saved = await save_upload(file, "image")
    try:
        return await run_in_threadpool(bitmind.analyze_image, saved, key)
    finally:
        if os.path.exists(saved.path):
            os.remove(saved.path)


@router.post("/analyze/audio/ssl", response_model=AnalysisResult, tags=["analysis"], responses=ERRORS)
async def analyze_audio_ssl(request: Request, file: UploadFile = File(...)) -> AnalysisResult:
    """Run the optional local SSL-AASIST speech check."""
    return await _analyse_sync(request, file, "audio", ssl_audio=True)


@router.post("/analyze/audio/zerotrue", tags=["analysis"], responses=ERRORS)
async def analyze_audio_zerotrue(
    request: Request, file: UploadFile = File(...), x_zerotrue_key: str = Header(default="")
) -> dict:
    """Send a user-selected audio file and per-request key to ZeroTrue."""
    key = _validate_provider_key(x_zerotrue_key, "ZeroTrue")
    await run_in_threadpool(check_rate_limit, request, "fast")
    saved = await save_upload(file, "audio")
    try:
        return await run_in_threadpool(zerotrue_audio.analyze, saved, key)
    finally:
        if os.path.exists(saved.path):
            os.remove(saved.path)


@router.post(
    "/analyze/video/bitmind",
    response_model=BitMindVideoJobStatus,
    status_code=202,
    tags=["analysis"],
    responses=ERRORS,
)
async def analyze_video_bitmind(
    request: Request, file: UploadFile = File(...), x_bitmind_key: str = Header(default="")
) -> BitMindVideoJobStatus:
    """Validate and queue a user-selected video for BitMind Oracle (202); poll job status."""
    key = _validate_provider_key(x_bitmind_key, "BitMind")
    await run_in_threadpool(check_rate_limit, request, "video")
    await run_in_threadpool(bitmind.ensure_video_job_capacity)
    saved = await save_upload(file, "video")
    return await run_in_threadpool(bitmind.start_video_job, saved, key)


@router.get(
    "/analyze/video/bitmind/jobs/{job_id}",
    response_model=BitMindVideoJobStatus,
    tags=["jobs"],
    responses={404: {"model": ErrorBody}, 429: {"model": ErrorBody}},
)
def get_bitmind_video_job(job_id: str, request: Request) -> BitMindVideoJobStatus:
    check_rate_limit(request, "poll")
    return bitmind.get_video_job(job_id)


@router.post("/analyze/video", response_model=JobStatus, status_code=202, tags=["analysis"], responses=ERRORS)
async def analyze_video(
    request: Request,
    file: UploadFile = File(...),
    callback_url: str | None = Form(None, max_length=2048),
) -> JobStatus:
    """Start a video job (202); poll GET /jobs/{job_id}.

    E2 (API 1.5): with an API key, ``callback_url`` (a public https:// URL) also receives a
    signed POST of the final job status; see ``GET /webhooks/secret``.
    """
    await run_in_threadpool(check_rate_limit, request, "video")
    caller = resolve_client(request)
    # Before the upload is stored: a refused callback costs no disk and no queue slot.
    webhook = await run_in_threadpool(webhooks.prepare, callback_url, request.headers.get("x-api-key"), caller.keyed)
    await run_in_threadpool(dispatch.ensure_capacity, dispatch.VIDEO, not caller.keyed)
    saved = await save_upload(file, "video")
    return await run_in_threadpool(dispatch.start_video, saved, webhook)


@router.get(
    "/webhooks/secret",
    response_model=WebhookSecret,
    tags=["jobs"],
    responses={403: {"model": ErrorBody}, 422: {"model": ErrorBody}},
)
def webhook_secret(request: Request) -> WebhookSecret:
    """E2: the calling API key's webhook signing secret (never shown to anonymous clients)."""
    check_rate_limit(request, "poll")
    if not settings.webhooks_enabled:
        raise webhooks.WebhooksDisabled()
    key = request.headers.get("x-api-key")
    if not client_identity(request)[1] or not key:
        raise webhooks.WebhookNeedsKey()
    return WebhookSecret(
        secret=webhooks.secret_for_api_key(key),
        signature_header=webhooks.SIGNATURE_HEADER,
        timestamp_header=webhooks.TIMESTAMP_HEADER,
        scheme=webhooks.SCHEME,
        tolerance_s=settings.webhook_timestamp_tolerance_s,
    )


# ------------------------------------------------------- batches and links (E4)
@router.post("/analyze/batch", response_model=BatchStatus, status_code=202, tags=["analysis"], responses=ERRORS)
async def analyze_batch(request: Request, file: list[UploadFile] = File(...)) -> BatchStatus:
    """Up to ``MML_BATCH_MAX`` files (repeat the ``file`` field); each becomes a job.

    Every item counts against its own rate-limit bucket, and its queue must have room,
    before anything is stored. A file refused by validation fails alone, with its message;
    one that is not media by its first bytes is refused without being written to disk.
    Poll ``GET /batches/{batch_id}``; ``items[].index`` is the file's position.
    """
    if len(file) > settings.batch_max:
        raise AnalysisError(f"Send at most {settings.batch_max} files at once.", 422)
    kinds = [await peek_kind(f) for f in file]
    n_video = sum(k == "video" for k in kinds)
    n_fast = sum(k in ("image", "audio") for k in kinds)
    n_unknown = sum(k is None for k in kinds)  # refused below, but still paid for: no free batches
    await run_in_threadpool(check_rate_limit, request, "fast", n_fast + n_unknown)
    await run_in_threadpool(check_rate_limit, request, "video", n_video)
    anonymous = not client_identity(request)[1]
    if n_fast:
        await run_in_threadpool(dispatch.ensure_capacity, dispatch.FAST)
    if n_video:
        await run_in_threadpool(dispatch.ensure_capacity, dispatch.VIDEO, anonymous)

    items: list[dict[str, Any]] = []
    for index, upload in enumerate(file):
        if kinds[index] is None:
            # Not media by its first bytes: it was charged to no rate-limit bucket, so it must not
            # reach the disk either (validate_saved would refuse it after spooling up to 100 MB).
            empty = not await upload.read(1)
            message = (
                "The uploaded file is empty." if empty else "Unsupported file format. Use an image, audio or video file."
            )
            items.append({"index": index, "media_type": None, "error": message})
            continue
        try:
            saved = await save_upload_any(upload)
            job = await run_in_threadpool(dispatch.start_job, saved)
        except AnalysisError as exc:
            items.append({"index": index, "media_type": kinds[index], "error": exc.message})
            continue
        items.append({"index": index, "media_type": saved.kind, "job_id": job.job_id})
    batch_id = await run_in_threadpool(batches.create, items)
    return await run_in_threadpool(batches.get, batch_id)


@router.get("/batches/{batch_id}", response_model=BatchStatus, tags=["jobs"], responses={404: {"model": ErrorBody}})
def get_batch(batch_id: str, request: Request) -> BatchStatus:
    check_rate_limit(request, "poll")
    return batches.get(batch_id)


@router.post(
    "/analyze/url",
    response_model=JobStatus,
    status_code=202,
    tags=["analysis"],
    responses={**ERRORS, 403: {"model": ErrorBody}, 502: {"model": ErrorBody}},
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {"application/json": {"schema": {"$ref": "#/components/schemas/UrlRequest"}}},
        }
    },
)
async def analyze_url(request: Request) -> JobStatus:
    """Download public media from an https:// link and analyse it as a job (any kind).

    Off unless ``MML_URL_FETCH_ENABLED``. The download is SSRF-safe (``core/fetch.py``); the
    bytes then go through the same checks as an upload. The URL is never stored or logged.
    """
    if not settings.url_fetch_enabled:
        raise AnalysisError("Analysing links is turned off on this server. Upload the file instead.", 403)
    await run_in_threadpool(check_rate_limit, request, "url")
    try:
        body = UrlRequest.model_validate_json(await _read_capped(request, 8 * 1024))
    except ValidationError as exc:
        raise AnalysisError('Send a link as JSON, like {"url": "https://example.com/photo.jpg"}.', 422) from exc
    kind = body.media_type
    anonymous = not client_identity(request)[1]
    if kind:  # known up front: refuse before downloading anything
        await run_in_threadpool(dispatch.ensure_capacity, dispatch.queue_for(kind), anonymous)
    max_mb = settings.max_mb(kind) if kind else max(settings.max_mb(k) for k in ("image", "audio", "video"))
    download = await run_in_threadpool(fetch.fetch, body.url, max_mb * CHUNK)
    saved = await run_in_threadpool(validate_saved, download.path, download.size, download.sha256, kind)
    try:
        if not kind:
            await run_in_threadpool(dispatch.ensure_capacity, dispatch.queue_for(saved.kind), anonymous)
        return await run_in_threadpool(dispatch.start_job, saved)
    finally:
        if os.path.exists(saved.path):  # stored or refused: the temp copy never outlives the request
            os.remove(saved.path)


# --------------------------------------------------------------------- jobs
@router.get("/jobs/{job_id}", response_model=JobStatus, tags=["jobs"], responses={404: {"model": ErrorBody}})
def get_job(job_id: str, request: Request) -> JobStatus:
    check_rate_limit(request, "poll")
    return jobs.get_job(job_id)


@router.get(
    "/jobs/{job_id}/events",
    tags=["jobs"],
    response_class=StreamingResponse,
    responses={
        200: {"content": {"text/event-stream": {}}, "description": "progress / done / failed events"},
        404: {"model": ErrorBody},
        429: {"model": ErrorBody},
        503: {"model": ErrorBody},
    },
)
async def job_events(job_id: str, request: Request) -> StreamingResponse:
    """Live job state over Server-Sent Events (E1). Polling /jobs/{id} stays the fallback."""
    await run_in_threadpool(check_rate_limit, request, "poll")  # once per connection
    first = await run_in_threadpool(jobs.get_job, job_id)  # 404 before the stream opens
    events.check_capacity()  # 503 past MML_SSE_MAX_STREAMS; the stream counts itself once it starts
    return StreamingResponse(
        events.stream(job_id, first, request), media_type="text/event-stream", headers=events.HEADERS
    )


@router.delete("/jobs/{job_id}", status_code=204, tags=["jobs"], responses={404: {"model": ErrorBody}})
def cancel_job(job_id: str, request: Request) -> Response:
    check_rate_limit(request, "poll")
    dispatch.cancel_job(job_id)
    return Response(status_code=204)


# ---------------------------------------------------------------- analyses
@router.get(
    "/analyses/{analysis_id}", response_model=AnalysisResult, tags=["analyses"], responses={404: {"model": ErrorBody}}
)
def get_analysis(analysis_id: str, request: Request) -> AnalysisResult:
    """Re-fetch a stored result while it is within retention (7 days)."""
    check_rate_limit(request, "poll")
    return results.get_result(analysis_id)


@router.get(
    "/analyses/{analysis_id}/explanation",
    response_model=Explanation,
    tags=["analyses"],
    responses={404: {"model": ErrorBody}},
)
def get_explanation(
    analysis_id: str, request: Request, method: str = "gradcam", target: str | None = None
) -> Explanation:
    """Class-activation maps: attention + boxes, never pixels.

    ``method``: gradcam (default, original behaviour) | gradcampp | eigencam | scorecam.
    ``target``: face (face model on each crop) | image (Swin model, whole image);
    omitted = faces if any were found, else the whole image. ``available`` lists what exists.
    """
    check_rate_limit(request, "poll")
    return results.get_explanation(
        analysis_id,
        {"face": settings.face_model_id, "image": settings.image_model_id},
        method=method,
        target=target,
        layers={"face": "features[-1]", "image": "swin.encoder.layers[-1].blocks[-1].layernorm_before"},
    )


@router.get(
    "/analyses/{analysis_id}/forensics",
    response_model=ForensicsView,
    tags=["analyses"],
    responses={404: {"model": ErrorBody}},
)
def get_forensics(analysis_id: str, request: Request) -> ForensicsView:
    """Forensic layers (ELA, noise residual, spectrum): coarse grids of numbers, never pixels.

    The browser scales each grid over the user's own copy of the file, like Grad-CAM.
    """
    check_rate_limit(request, "poll")
    return results.get_forensics(analysis_id)


@router.get(
    "/analyses/{analysis_id}/audio-explanation",
    response_model=AudioExplanation,
    tags=["analyses"],
    responses={404: {"model": ErrorBody}},
)
def get_audio_explanation(analysis_id: str, request: Request) -> AudioExplanation:
    """B2: where in time and frequency the audio model heard the fake (occlusion), as numbers only.

    The browser draws the grid over the user's own spectrogram; no audio is stored or returned.
    """
    check_rate_limit(request, "poll")
    return results.get_audio_explanation(analysis_id, settings.audio_model_id)


# ----------------------------------------------------------------- receipts
@router.get(
    "/analyses/{analysis_id}/receipt",
    response_model=Receipt,
    tags=["analyses"],
    responses={404: {"model": ErrorBody}, 429: {"model": ErrorBody}},
)
def get_receipt(analysis_id: str, request: Request) -> Receipt:
    """B4: the verdict, scores and model revisions of a stored result, HMAC-signed.

    The browser embeds it in the report it builds, so the report can be checked later.
    """
    check_rate_limit(request, "poll")
    return results.get_receipt(analysis_id)


@router.post(
    "/receipts/verify",
    response_model=ReceiptCheck,
    tags=["analyses"],
    responses={413: {"model": ErrorBody}, 429: {"model": ErrorBody}},
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {"application/json": {"schema": {"$ref": "#/components/schemas/Receipt"}}},
        }
    },
)
async def verify_receipt(request: Request) -> ReceiptCheck:
    """B4: was this receipt issued by this service, unchanged? Works after the result expired.

    Anything that is not a receipt answers 200 with ``valid: false``: a verifier only needs
    yes or no. The body is read with a cap, because the route parses JSON itself.
    """
    await run_in_threadpool(check_rate_limit, request, "poll")
    raw = await _read_capped(request, receipts.MAX_RECEIPT_BYTES)
    return receipts.verify_bytes(raw)


async def _read_capped(request: Request, limit: int) -> bytes:
    chunks: list[bytes] = []
    size = 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > limit:
            raise AnalysisError("This is too large to be a receipt.", 413)
        chunks.append(chunk)
    return b"".join(chunks)


# ------------------------------------------------ duplicate detection
@router.post(
    "/duplicate-detection/compare",
    response_model=DuplicateCompareResponse,
    tags=["duplicate-detection"],
    responses=ERRORS,
)
async def compare_duplicates(
    request: Request,
    files: list[UploadFile] = File(...),
) -> DuplicateCompareResponse:
    """Compare a batch of 2-20 images for exact byte duplicates (SHA-256) and perceptual similarity (pHash)."""
    return await run_in_threadpool(duplicate_detector.compare_batch, files)
