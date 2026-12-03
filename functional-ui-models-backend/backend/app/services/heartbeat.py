"""Worker heartbeats -> ``GET /models`` and ``GET /ready`` (design doc Section 3).

The API process never loads a model, so it cannot know load state itself.
Each worker publishes ``worker:<id>`` every 10 s (TTL 30 s) with its queues and
the models it has loaded. A dead worker simply disappears when its key expires.
"""

from __future__ import annotations

import json
import os
import socket
import threading
import time
import uuid
from typing import Any, cast

from app.core.config import settings
from app.core.logging import get_logger
from app.core.redis import get_redis
from app.detectors.registry import QUEUE_MODELS
from app.detectors.ssl_audio import SSL_AUDIO_NAME, SSL_AUDIO_QUEUE

log = get_logger(__name__)

MODEL_KEYS: tuple[str, ...] = ("image", "face", "audio", "video")
OPTIONAL_KEYS: tuple[str, ...] = ("aasist",)  # A6: listed only when a worker reports it
MEDIA_TYPE = {"image": "image", "face": "face", "audio": "audio", "video": "video", "aasist": "audio"}


def worker_id() -> str:
    return f"{socket.gethostname()}-{os.getpid()}-{uuid.uuid4().hex[:6]}"


def publish(wid: str, queues: list[str], models: dict[str, dict[str, Any]]) -> None:
    payload = {"queues": queues, "models": models, "ts": time.time()}
    get_redis().set(f"worker:{wid}", json.dumps(payload), ex=settings.heartbeat_ttl_s)


def start_heartbeat_thread(wid: str, queues: list[str], snapshot) -> threading.Thread:  # type: ignore[no-untyped-def]
    """Daemon thread publishing ``snapshot()`` every ``heartbeat_interval_s``."""

    def loop() -> None:
        while True:
            try:
                publish(wid, queues, snapshot())
            except Exception:  # noqa: BLE001 – Redis blips must not kill the worker
                log.warning("heartbeat_failed", exc_info=True)
            time.sleep(settings.heartbeat_interval_s)

    t = threading.Thread(target=loop, name="mml-heartbeat", daemon=True)
    t.start()
    return t


def live_workers() -> list[dict[str, Any]]:
    r = get_redis()
    out = []
    for key in r.scan_iter("worker:*", count=100):
        raw = cast("str | None", r.get(key))  # sync client, decode_responses=True
        if raw:
            try:
                out.append(json.loads(raw))
            except json.JSONDecodeError:
                continue
    return out


def models_view() -> list[dict[str, Any]]:
    """Shape of ``GET /models``: one entry per registry key, loaded if any worker has it."""
    names = {
        "image": settings.image_model_id,
        "face": settings.face_model_id,
        "audio": settings.audio_model_id,
        "video": settings.face_model_id,  # composite over the face model
        "aasist": "clovaai/aasist",
    }
    workers = live_workers()
    view = []
    present = [k for k in OPTIONAL_KEYS if any(k in w.get("models", {}) for w in workers)]
    for key in (*MODEL_KEYS, *present):
        reports = [w["models"][key] for w in workers if key in w.get("models", {})]
        report: dict[str, Any] = reports[0] if reports else {}
        view.append(
            {
                "key": key,
                "name": report.get("name") or names[key],
                "media_type": MEDIA_TYPE[key],
                # "loaded" keeps its original meaning for clients: a worker can serve it now
                # (D3: a lazy model that hasn't failed counts; it loads on first use).
                "loaded": any(servable(m) for m in reports),
                "revision": report.get("revision"),
                "resident": any(bool(m.get("loaded")) for m in reports),  # in memory right now
                "lazy": any(bool(m.get("lazy")) for m in reports),
            }
        )
    if settings.ssl_audio_enabled:
        loaded = any(SSL_AUDIO_QUEUE in w.get("queues", []) and w.get("models", {}).get("audio_ssl", {}).get("loaded") for w in workers)
        view.append({"key": "audio_ssl", "name": SSL_AUDIO_NAME, "media_type": "audio", "loaded": bool(loaded), "max_duration_s": settings.ssl_audio_max_seconds})
    return view


def servable(model: dict[str, Any]) -> bool:
    """In memory, or lazy and able to load (D3). Heartbeats from older workers lack the keys."""
    return bool(model.get("loaded")) or (bool(model.get("lazy")) and not model.get("failed"))


def ready_queues(*, include_ssl_audio: bool = False) -> dict[str, int]:
    """Workers per queue that have every model the queue needs loaded."""
    required = dict(QUEUE_MODELS)
    if include_ssl_audio and settings.ssl_audio_enabled:
        required[SSL_AUDIO_QUEUE] = ("audio_ssl",)
    counts = {q: 0 for q in required}
    for w in live_workers():
        models = w.get("models", {})
        for q in w.get("queues", []):
            if q in counts and all(servable(models.get(k, {})) for k in required[q]):
                counts[q] += 1
    return counts
