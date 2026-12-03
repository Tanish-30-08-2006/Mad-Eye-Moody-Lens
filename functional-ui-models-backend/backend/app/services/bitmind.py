"""Forward validated image/video uploads to BitMind Oracle Subnet 34 endpoints."""

from __future__ import annotations

import base64
import json
import os
import re
import threading
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import Any, cast

import requests

from app.core.config import settings
from app.core.errors import INTERNAL_ERROR_MESSAGE, AnalysisError, NotFound, QueueFull
from app.core.logging import get_logger
from app.core.redis import get_redis
from app.core.uploads import SavedUpload
from app.schemas import BitMindVideoJobStatus

log = get_logger(__name__)

IMAGE_ENDPOINT = "https://api.bitmind.ai/oracle/v1/34/detect-image"
VIDEO_ENDPOINT = "https://api.bitmind.ai/oracle/v1/34/detect-video"
VIDEO_UPLOAD_URL_ENDPOINT = "https://api.bitmind.ai/oracle/v1/34/get-video-upload-url"
APPLICATION_HEADER = "oracle-api"
DIRECT_VIDEO_MAX_BYTES = 10 * 1024 * 1024
UPSTREAM_MAX_VIDEO_BYTES = 200 * 1024 * 1024

_JOB_KEY_PREFIX = "bitmind:job:"
_JOB_TTL_S = 3600
_MAX_ACTIVE_VIDEO_JOBS = 16
_VIDEO_EXECUTOR = ThreadPoolExecutor(max_workers=4, thread_name_prefix="bitmind-video")
_ACTIVE_LOCK = threading.Lock()
_ACTIVE_JOBS = 0

_VIDEO_EXTENSIONS = {
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/x-matroska": "mkv",
    "video/x-msvideo": "avi",
}

_NEGATED_AI_RE = re.compile(r"\b(?:not|non|no)\s+ai\b")
_AMBIGUOUS_TOKENS = frozenset(
    {
        "uncertain",
        "ambiguous",
        "inconclusive",
        "unknown",
        "pending",
        "processing",
        "queued",
        "error",
        "indeterminate",
    }
)
_AI_TOKENS = frozenset(
    {"ai", "artificial", "fake", "synthetic", "deepfake", "manipulated", "generated", "spoof"}
)
_REAL_TOKENS = frozenset({"real", "human", "authentic", "genuine", "original", "bonafide"})


def max_video_bytes() -> int:
    """Align BitMind's server limit with MML_MAX_VIDEO_MB while honoring BitMind's 200 MB cap."""
    return min(settings.max_video_mb * 1024 * 1024, UPSTREAM_MAX_VIDEO_BYTES)


def parse_bitmind_label(raw_label: str) -> bool:
    """Map an explicit BitMind string verdict label to fake (True) / real (False).

    Rejects negated, processing, unknown, or conflicting labels rather than using
    loose substring matching (e.g. ``"not_ai"``, ``"uncertain"``, ``"human (no ai)"``).
    """
    normalized = re.sub(r"[^a-z0-9]+", " ", raw_label.strip().lower()).strip()
    if not normalized:
        raise ValueError("BitMind returned an empty verdict label.")

    tokens = normalized.split()
    if any(token in _AMBIGUOUS_TOKENS for token in tokens):
        raise ValueError(f"BitMind returned an ambiguous or incomplete verdict label: {raw_label!r}")

    has_real = bool(_NEGATED_AI_RE.search(normalized))
    stripped = _NEGATED_AI_RE.sub(" ", normalized)
    remaining_tokens = stripped.split()

    has_ai = any(token in _AI_TOKENS for token in remaining_tokens)
    has_real = has_real or any(token in _REAL_TOKENS for token in remaining_tokens)

    if has_ai and has_real:
        raise ValueError(f"BitMind returned conflicting verdict signals: {raw_label!r}")
    if has_ai:
        return True
    if has_real:
        return False
    raise ValueError(f"BitMind returned an unsupported verdict label: {raw_label!r}")


def _extract_verdict(payload: dict[str, Any]) -> bool:
    is_ai = payload.get("isAI")
    if isinstance(is_ai, bool):
        return is_ai
    prediction = payload.get("prediction")
    if isinstance(prediction, bool):
        return prediction
    label = payload.get("label")
    if isinstance(label, str):
        try:
            return parse_bitmind_label(label)
        except ValueError as exc:
            raise AnalysisError("BitMind returned an unsupported or ambiguous verdict label.", 502) from exc
    raise AnalysisError("BitMind returned an unexpected response without a usable AI verdict.", 502)


def _auth_headers(api_key: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {api_key}",
        "x-bitmind-application": APPLICATION_HEADER,
    }


def _parse_json_response(response: requests.Response) -> dict[str, Any]:
    if response.status_code in (401, 403):
        raise AnalysisError("BitMind rejected the API key. Check the key and try again.", 401)
    if response.status_code == 429:
        raise AnalysisError("BitMind rate limit reached. Please try again later.", 429)
    if not 200 <= response.status_code < 300:
        raise AnalysisError(f"BitMind returned HTTP {response.status_code}.", 502)
    try:
        payload = response.json()
    except ValueError as exc:
        raise AnalysisError("BitMind returned an invalid response.", 502) from exc
    if not isinstance(payload, dict):
        raise AnalysisError("BitMind returned an invalid response.", 502)
    return payload


def _request(url: str, *, timeout: tuple[int, int], **kwargs: Any) -> requests.Response:
    try:
        return requests.post(url, timeout=timeout, allow_redirects=False, **kwargs)
    except requests.Timeout as exc:
        raise AnalysisError("BitMind timed out. Please try again.", 504) from exc
    except requests.RequestException as exc:
        raise AnalysisError("Could not reach BitMind. Check the server's internet connection.", 502) from exc


def analyze_image(saved: SavedUpload, api_key: str) -> dict[str, Any]:
    """Encode a validated image as a Data URI and forward to BitMind detect-image."""
    if saved.kind != "image":
        raise AnalysisError("BitMind image analysis accepts image files only.", 415)
    with open(saved.path, "rb") as fh:
        encoded = base64.b64encode(fh.read()).decode("ascii")
    data_uri = f"data:{saved.mime};base64,{encoded}"
    response = _request(
        IMAGE_ENDPOINT,
        headers=_auth_headers(api_key),
        json={"image": data_uri, "rich": True},
        timeout=(10, 60),
    )
    payload = _parse_json_response(response)
    _extract_verdict(payload)
    return payload


def analyze_video(
    saved: SavedUpload,
    api_key: str,
    on_stage: Callable[[str], None] | None = None,
) -> dict[str, Any]:
    """Forward a validated video to BitMind detect-video (direct <= 10 MB, presigned S3 > 10 MB)."""
    if saved.kind != "video":
        raise AnalysisError("BitMind video analysis accepts video files only.", 415)
    limit_bytes = max_video_bytes()
    if saved.size > limit_bytes:
        limit_mb = limit_bytes // (1024 * 1024)
        raise AnalysisError(f"BitMind video uploads on this server are limited to {limit_mb} MB.", 413)

    ext = _VIDEO_EXTENSIONS.get(saved.mime, "mp4")
    filename = f"video-upload.{ext}"
    headers = _auth_headers(api_key)

    if saved.size <= DIRECT_VIDEO_MAX_BYTES:
        if on_stage:
            on_stage("analysing")
        with open(saved.path, "rb") as video:
            response = _request(
                VIDEO_ENDPOINT,
                headers=headers,
                data={"rich": "true"},
                files={"video": (filename, video, saved.mime)},
                timeout=(10, 180),
            )
        payload = _parse_json_response(response)
        _extract_verdict(payload)
        return payload

    if on_stage:
        on_stage("uploading")
    # BitMind API Gateway caps direct multipart uploads at 10 MB; larger videos use presigned S3 upload.
    presign_resp = _request(
        VIDEO_UPLOAD_URL_ENDPOINT,
        headers=headers,
        json={"filename": filename, "contentType": saved.mime},
        timeout=(10, 60),
    )
    presign = _parse_json_response(presign_resp)
    upload_url = presign.get("url")
    video_url = presign.get("videoUrl")
    fields = presign.get("fields")
    if (
        not isinstance(upload_url, str)
        or not upload_url.startswith("https://")
        or not isinstance(video_url, str)
        or not video_url.startswith("https://")
        or not isinstance(fields, dict)
    ):
        raise AnalysisError("BitMind returned incomplete upload instructions.", 502)

    form_fields = {str(k): str(v) for k, v in fields.items() if v is not None}
    with open(saved.path, "rb") as video:
        upload_resp = _request(
            upload_url,
            data=form_fields,
            files={"file": (filename, video, saved.mime)},
            timeout=(10, 180),
        )
    if not 200 <= upload_resp.status_code < 300:
        raise AnalysisError(f"BitMind temporary video upload failed (HTTP {upload_resp.status_code}).", 502)

    if on_stage:
        on_stage("analysing")
    detect_resp = _request(
        VIDEO_ENDPOINT,
        headers=headers,
        json={"video": video_url, "rich": True, "startTime": 0, "fps": 30},
        timeout=(10, 180),
    )
    payload = _parse_json_response(detect_resp)
    _extract_verdict(payload)
    return payload


def _save_job_state(status: BitMindVideoJobStatus) -> None:
    """Persist non-secret job status in Redis (never stores API keys or media)."""
    get_redis().set(f"{_JOB_KEY_PREFIX}{status.job_id}", status.model_dump_json(), ex=_JOB_TTL_S)


def _run_video_job(job_id: str, saved: SavedUpload, api_key: str) -> None:
    global _ACTIVE_JOBS
    try:
        _save_job_state(BitMindVideoJobStatus(job_id=job_id, status="running", stage="uploading"))
        payload = analyze_video(
            saved,
            api_key,
            on_stage=lambda stage: _save_job_state(
                BitMindVideoJobStatus(
                    job_id=job_id,
                    status="running",
                    stage="uploading" if stage == "uploading" else "analysing",
                )
            ),
        )
        _save_job_state(BitMindVideoJobStatus(job_id=job_id, status="done", stage=None, result=payload))
    except AnalysisError as exc:
        _save_job_state(
            BitMindVideoJobStatus(
                job_id=job_id,
                status="failed",
                stage=None,
                error=exc.message,
                status_code=exc.status_code,
            )
        )
    except Exception as exc:  # noqa: BLE001
        log.exception("bitmind_video_job_failed", error_type=type(exc).__name__)
        _save_job_state(
            BitMindVideoJobStatus(
                job_id=job_id,
                status="failed",
                stage=None,
                error=INTERNAL_ERROR_MESSAGE,
                status_code=500,
            )
        )
    finally:
        if os.path.exists(saved.path):
            os.remove(saved.path)
        with _ACTIVE_LOCK:
            _ACTIVE_JOBS = max(0, _ACTIVE_JOBS - 1)


def ensure_video_job_capacity() -> None:
    with _ACTIVE_LOCK:
        if _ACTIVE_JOBS >= _MAX_ACTIVE_VIDEO_JOBS:
            raise QueueFull()


def start_video_job(saved: SavedUpload, api_key: str) -> BitMindVideoJobStatus:
    """Start an async BitMind video analysis job without persisting the API key."""
    global _ACTIVE_JOBS
    with _ACTIVE_LOCK:
        if _ACTIVE_JOBS >= _MAX_ACTIVE_VIDEO_JOBS:
            if os.path.exists(saved.path):
                os.remove(saved.path)
            raise QueueFull()
        _ACTIVE_JOBS += 1

    job_id = uuid.uuid4().hex
    initial = BitMindVideoJobStatus(job_id=job_id, status="queued", stage="queued")
    try:
        _save_job_state(initial)
        _VIDEO_EXECUTOR.submit(_run_video_job, job_id, saved, api_key)
        return initial
    except Exception:
        with _ACTIVE_LOCK:
            _ACTIVE_JOBS = max(0, _ACTIVE_JOBS - 1)
        if os.path.exists(saved.path):
            os.remove(saved.path)
        raise


def get_video_job(job_id: str) -> BitMindVideoJobStatus:
    """Read a BitMind video job status from Redis (returns 404 when missing or expired)."""
    try:
        uuid.UUID(hex=job_id)
    except ValueError as exc:
        raise NotFound("Job") from exc
    raw = cast("str | bytes | None", get_redis().get(f"{_JOB_KEY_PREFIX}{job_id}"))
    if not raw:
        raise NotFound("Job")
    data = raw.decode("utf-8") if isinstance(raw, bytes) else raw
    return BitMindVideoJobStatus.model_validate(json.loads(data))
