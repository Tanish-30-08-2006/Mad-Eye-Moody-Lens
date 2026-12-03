"""D2. Content-hash result cache (docs/features/04-performance.md).

The API already reads every upload once (size cap), so it hashes it on the way
(``SavedUpload.sha256``). If the same bytes were analysed with the same models,
pipeline and settings within retention, the stored result is returned at once with
``details.cached = true`` and no worker task runs. Viral media (the same file sent by
many Telegram and extension users) is the main win.

Privacy and correctness decisions:

* **Keyed by an HMAC, not the raw file hash.** Redis holds
  ``rc:<HMAC(secret, fingerprint | sha256)>`` -> ``analysis_id``. Someone with Redis
  access but not ``MML_CLIENT_HASH_SECRET`` can't test whether a known file was
  uploaded. No media and no result is stored here; results stay in the analyses
  table with their usual 7-day expiry, and the entry expires with them.
* **Automatic invalidation.** The fingerprint covers everything that can change the
  answer: model ids and pins, detector backend, ``PIPELINE_VERSION``, bands,
  aggregation, the evidence policy and extractor list, frame count and window length.
  Change any of them (or bump ``PIPELINE_VERSION`` when pipeline code changes) and old
  entries simply stop matching.
* **Written by the worker, only after the result is saved**, so a hit never points at
  a half-written or failed analysis. An entry whose analysis has expired is a miss.
* Unpinned models (``revision=None``) are fingerprinted as "unpinned": pin them in
  production, as CLAUDE.md requires, or a re-download won't invalidate the cache.
"""

from __future__ import annotations

import hashlib
import hmac
import json

from app.core.config import settings
from app.core.errors import NotFound
from app.core.logging import get_logger
from app.core.metrics import RESULT_CACHE
from app.core.redis import get_redis
from app.schemas import API_VERSION, AnalysisResult

log = get_logger(__name__)

# Bump when pipeline code changes what a result contains for the same inputs.
PIPELINE_VERSION = "2026.11-s3.5"  # s3.3: B1 multi-method explanations; s3.4: B2 audio saliency; s3.5: A7 tracks

MODELS_BY_KIND = {"image": ("image", "face"), "audio": ("audio",), "video": ("face", "audio")}


def _model_pins(kind: str) -> dict[str, str]:
    pins = {
        "image": (settings.image_model_id, settings.image_model_revision),
        "face": (settings.face_model_id, settings.face_model_sha256),
        "audio": (settings.audio_model_id, settings.audio_model_revision),
    }
    return {key: f"{pins[key][0]}@{pins[key][1] or 'unpinned'}" for key in MODELS_BY_KIND[kind]}


def fingerprint(kind: str) -> str:
    """Everything except the bytes that decides the result for a ``kind`` upload."""
    parts = {
        "kind": kind,
        "pipeline": PIPELINE_VERSION,
        "api": API_VERSION,
        "backend": settings.detector_backend,
        "models": _model_pins(kind),
        "bands": [settings.band_low, settings.band_high],
        "aggregation": [settings.aggregation, sorted(settings.aggregation_weights.items())],
        "evidence": [settings.evidence_policy, list(settings.forensics_enabled)],
        "video": [settings.video_frames, settings.video_check_audio, settings.video_silence_dbfs],
        "temporal": [
            settings.temporal_enabled,
            settings.track_min_iou,
            settings.temporal_min_frames,
            settings.temporal_max_tracks,
            settings.temporal_flicker_threshold,
            settings.temporal_track_gap,
        ],
        "audio": [settings.audio_window_s],
        # D1 runtime choice and the optional A6/A8 models change scores and findings: a result made
        # with another runtime or without/with these models must never be served from the cache.
        "runtime": [sorted(settings.onnx_models), settings.onnx_precision],
        "extra_models": [
            settings.aasist_enabled and settings.aasist_sha256,
            settings.syncnet_enabled and settings.syncnet_sha256,
        ],
        "explain": [
            settings.explain_enabled,
            settings.explain_max_frames,
            settings.explain_methods,
            settings.explain_image_model,
            settings.explain_faithfulness,
            settings.scorecam_top_k,
            settings.audio_saliency,
        ],
    }
    return json.dumps(parts, sort_keys=True, separators=(",", ":"))


def cache_key(kind: str, sha256: str) -> str:
    msg = f"mml-result-cache|{fingerprint(kind)}|{sha256}".encode()
    return hmac.new(settings.client_hash_secret.encode(), msg, hashlib.sha256).hexdigest()


def _redis_key(key: str) -> str:
    return f"rc:{key}"


def lookup(kind: str, key: str) -> AnalysisResult | None:
    """Stored result for this key, marked ``details.cached``; ``None`` on a miss. Never raises."""
    if not settings.result_cache_enabled:
        return None
    from app.services import results  # noqa: PLC0415 - results imports pipelines; keep this module light

    try:
        analysis_id = get_redis().get(_redis_key(key))
    except Exception:  # noqa: BLE001 - a cache outage must never fail an upload
        log.warning("result_cache_unavailable", exc_info=True)
        return None
    if not analysis_id:
        RESULT_CACHE.labels(kind, "miss").inc()
        return None
    try:
        result = results.get_result(str(analysis_id))
    except NotFound:
        get_redis().delete(_redis_key(key))  # the analysis expired before its cache entry
        RESULT_CACHE.labels(kind, "expired").inc()
        return None
    RESULT_CACHE.labels(kind, "hit").inc()
    return mark_cached(result)


def mark_cached(result: AnalysisResult) -> AnalysisResult:
    return result.model_copy(update={"details": {**result.details, "cached": True}})


def remember(key: str | None, analysis_id: str) -> None:
    """Worker side, after ``save_output``: point the key at the saved analysis."""
    if not key or not settings.result_cache_enabled:
        return
    try:
        get_redis().set(_redis_key(key), analysis_id, ex=settings.result_retention_days * 86400)
    except Exception:  # noqa: BLE001 - losing a cache entry only costs a re-analysis
        log.warning("result_cache_write_failed", exc_info=True)
