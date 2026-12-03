"""H1 load test: mixed traffic against a stub stack (no model inference).

    pip install locust                                   # not in requirements-dev: only for this test
    python -m scripts.stub_stack --rate-limits --quiet   # terminal 1, API on 127.0.0.1:8000
    locust -f load/locustfile.py --host http://127.0.0.1:8000 \
        --headless -u 50 -r 10 -t 90s --csv ../../docs/benchmarks/<date>-load/run   # terminal 2

Per user: images (half unique, half one repeated file, so the D2 cache is exercised), 5 s audio,
a 3 s video (202, then polling ``/jobs/{id}``), and ``/health`` + ``/models``, with 0.5-2 s think
time. 429 (rate limited), 503 (queue full / shedding) and 504 (sync wait ran out) are expected
under load and counted as successes with their own names, so the failure column shows only
real errors (5xx other than 503/504, wrong bodies, timeouts).

Real-model latency and memory are not measured here: use ``python -m bench`` on the demo laptop.
"""

from __future__ import annotations

import io
import os
import random
import shutil
import subprocess  # nosec B404 - fixed ffmpeg argv to make a test clip
import tempfile
import time

import numpy as np
import soundfile as sf
from locust import HttpUser, between, task
from PIL import Image

EXPECTED_UNDER_LOAD = {429, 503, 504}


def _png(seed: int | None) -> bytes:
    rng = np.random.default_rng(seed)
    buf = io.BytesIO()
    Image.fromarray(rng.integers(0, 255, (96, 96, 3), dtype=np.uint8)).save(buf, "PNG")
    return buf.getvalue()


def _wav(seconds: float = 5.0) -> bytes:
    buf = io.BytesIO()
    t = np.linspace(0, seconds, int(16000 * seconds), endpoint=False)
    sf.write(buf, (0.1 * np.sin(2 * np.pi * 220 * t)).astype("float32"), 16000, format="WAV")
    return buf.getvalue()


def _mp4(seconds: int = 3) -> bytes | None:
    if not shutil.which("ffmpeg"):
        return None
    out = os.path.join(tempfile.mkdtemp(), "clip.mp4")
    subprocess.run(  # nosec B603 B607 - fixed arguments
        ["ffmpeg", "-y", "-loglevel", "error",
         "-f", "lavfi", "-i", f"testsrc=duration={seconds}:size=320x240:rate=12",
         "-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}",
         "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", out],
        check=True,
    )
    with open(out, "rb") as f:
        return f.read()


REPEATED_PNG = _png(seed=0)
WAV = _wav()
MP4 = _mp4()


class LensUser(HttpUser):
    wait_time = between(0.5, 2.0)

    def _upload(self, path: str, name: str, data: bytes, mime: str, label: str):  # noqa: ANN202
        with self.client.post(path, files={"file": (name, data, mime)}, name=label, catch_response=True) as r:
            if r.status_code in EXPECTED_UNDER_LOAD:
                r.success()
                r.request_meta["name"] = f"{label} [{r.status_code}]"
            elif r.status_code >= 400:
                r.failure(f"{r.status_code}: {r.text[:120]}")
            return r

    @task(4)
    def image(self) -> None:
        data = REPEATED_PNG if random.random() < 0.5 else _png(seed=None)
        self._upload("/api/v1/analyze/image", "a.png", data, "image/png", "POST /analyze/image")

    @task(2)
    def audio(self) -> None:
        self._upload("/api/v1/analyze/audio", "a.wav", WAV, "audio/wav", "POST /analyze/audio")

    @task(1)
    def video(self) -> None:
        if MP4 is None:
            return
        r = self._upload("/api/v1/analyze/video", "a.mp4", MP4, "video/mp4", "POST /analyze/video")
        if r.status_code != 202:
            return
        job = r.json()["job_id"]
        deadline = time.monotonic() + 120
        while time.monotonic() < deadline:
            with self.client.get(f"/api/v1/jobs/{job}", name="GET /jobs/{id}", catch_response=True) as p:
                if p.status_code == 429:
                    p.success()
                elif p.status_code != 200:
                    p.failure(f"{p.status_code}")
                    return
                elif p.json()["status"] in ("done", "failed"):
                    return
            time.sleep(1.0)

    @task(1)
    def health_and_models(self) -> None:
        self.client.get("/api/v1/health", name="GET /health")
        self.client.get("/api/v1/models", name="GET /models")
