"""Cross-process integration tests: a running stack (API + Redis + Celery worker + database).

Unlike the backend's own suite (one process, eager Celery, fakeredis), these tests talk to real,
separate processes over HTTP, so they cover the joins between them: the API enqueues on Redis, a
worker picks the task up, writes the result to the database, and the API reads it back.

Run against the stub stack (no model weights, fixed scores):

    cd functional-ui-models-backend/backend
    python -m scripts.stub_stack --port 8100                 # terminal 1, prints READY
    MML_IT_URL=http://127.0.0.1:8100 pytest -v ../../docs/integration-testing/integration-tests

or against a real-model stack (dev.sh / Docker) with MML_IT_URL=http://127.0.0.1:8000 (or :8080).
Windows PowerShell: ``$env:MML_IT_URL="http://127.0.0.1:8100"; pytest -v ...``.

Optional: MML_IT_VIDEO=<clip with a visible face> makes the video test expect a finished result
on a real-model stack (a face-free clip is refused there with a plain-language message).
Every test is skipped when MML_IT_URL is not set.
"""

from __future__ import annotations

import io
import json
import os
import shutil
import subprocess
import tempfile
import time
import uuid

import httpx
import numpy as np
import pytest
import soundfile as sf
from PIL import Image

BASE = os.environ.get("MML_IT_URL", "").rstrip("/")
API = f"{BASE}/api/v1"
pytestmark = pytest.mark.skipif(not BASE, reason="set MML_IT_URL to a running stack")
VERDICTS = {"likely_real", "uncertain", "likely_fake"}


# ------------------------------------------------------------------ helpers
@pytest.fixture(scope="module")
def http():
    with httpx.Client(timeout=180) as c:
        yield c


def call(http, method, path, **kw):
    """One request; waits out 429 (rate limits are on in dev and production stacks)."""
    for _ in range(30):
        r = http.request(method, f"{API}{path}", **kw)
        if r.status_code != 429:
            return r
        time.sleep(float(r.headers.get("Retry-After", 5)) + 0.5)
    return r


def png(seed=0, size=(160, 120)):
    buf = io.BytesIO()
    Image.fromarray(np.random.default_rng(seed).integers(0, 255, (*size[::-1], 3), dtype=np.uint8)).save(buf, "PNG")
    return buf.getvalue()


def wav(seconds=5.0):
    buf = io.BytesIO()
    t = np.linspace(0, seconds, int(16000 * seconds), endpoint=False)
    sf.write(buf, (0.1 * np.sin(2 * np.pi * 220 * t)).astype("float32"), 16000, format="WAV")
    return buf.getvalue()


@pytest.fixture(scope="module")
def mp4():
    if os.environ.get("MML_IT_VIDEO"):
        with open(os.environ["MML_IT_VIDEO"], "rb") as fh:
            return fh.read()
    if not shutil.which("ffmpeg"):
        pytest.skip("ffmpeg not installed")
    out = os.path.join(tempfile.mkdtemp(), "clip.mp4")
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=duration=3:size=320x240:rate=12",
         "-f", "lavfi", "-i", "sine=frequency=440:duration=3", "-shortest", "-c:v", "libx264",
         "-pix_fmt", "yuv420p", "-c:a", "aac", out],
        check=True,
    )
    with open(out, "rb") as fh:
        return fh.read()


def upload(http, kind, data, name):
    return call(http, "POST", f"/analyze/{kind}", files={"file": (name, data, "application/octet-stream")})


def wait_job(http, job_id, limit_s=300):
    seen = []
    deadline = time.monotonic() + limit_s
    while time.monotonic() < deadline:
        j = call(http, "GET", f"/jobs/{job_id}").json()
        seen.append(j["progress"])
        if j["status"] in ("done", "failed"):
            return j, seen
        time.sleep(1)
    raise AssertionError(f"job {job_id} did not finish in {limit_s} s")


def is_stub(http):
    return any(m.get("revision") == "stub" for m in call(http, "GET", "/models").json())


# ------------------------------------------------------------- IT-01..04 health
def test_it01_health(http):
    r = call(http, "GET", "/health")
    assert r.status_code == 200 and r.json() == {"status": "ok"}


def test_it02_ready_comes_from_worker_heartbeats(http):
    """/ready is built from heartbeats the worker writes to Redis: proves API ↔ Redis ↔ worker."""
    r = call(http, "GET", "/ready")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "ready" and all(body["checks"][k] for k in ("database", "storage", "redis"))
    assert body["checks"]["workers"]["inference.fast"] >= 1 and body["checks"]["workers"]["inference.video"] >= 1


def test_it03_models_reported_by_the_worker(http):
    models = call(http, "GET", "/models").json()
    loaded = {m["key"] for m in models if m["loaded"]}
    assert {"image", "face", "audio", "video"} <= loaded


def test_it04_features_contract(http):
    f = call(http, "GET", "/features").json()
    assert {"api_version", "url_analysis", "batch_max", "aggregation", "max_mb", "webhooks"} <= set(f)


# ------------------------------------------------------- IT-05..09 analysis paths
def test_it05_image_round_trip_through_worker_and_database(http):
    r = upload(http, "image", png(seed=uuid.uuid4().int % 10_000), "photo.png")
    assert r.status_code == 200, r.text
    res = r.json()
    assert res["verdict"] in VERDICTS and 0.0 <= res["fake_probability"] <= 1.0 and res["scores"]
    stored = call(http, "GET", f"/analyses/{res['analysis_id']}")  # written by the worker, read by the API
    assert stored.status_code == 200 and stored.json()["verdict"] == res["verdict"]


def test_it06_identical_upload_is_served_from_the_result_cache(http):
    data = png(seed=4242)
    first = upload(http, "image", data, "a.png").json()
    second = upload(http, "image", data, "b.png").json()
    assert second["analysis_id"] == first["analysis_id"] and second["details"].get("cached") is True


def test_it07_audio_round_trip(http):
    r = upload(http, "audio", wav(5.0), "voice.wav")
    assert r.status_code == 200, r.text
    res = r.json()
    assert res["media_type"] == "audio" and abs(res["details"]["duration_s"] - 5.0) < 0.1 and res["segments"]


def test_it08_video_job_202_then_poll(http, mp4):
    r = upload(http, "video", mp4, "clip.mp4")
    assert r.status_code == 202, r.text
    job, progress = wait_job(http, r.json()["job_id"])
    assert progress == sorted(progress), "progress must never go backwards"
    if job["status"] == "done":
        assert job["result"]["details"]["frames_sampled"] >= 1
    else:  # a real face model finds no face in the synthetic test pattern
        assert not is_stub(http) and "No face was detected" in job["error"]


def test_it09_job_events_stream(http, mp4):
    job_id = upload(http, "video", mp4, "clip.mp4").json()["job_id"]
    events = []
    with http.stream("GET", f"{API}/jobs/{job_id}/events", timeout=300) as s:
        for line in s.iter_lines():
            if line.startswith("event:"):
                events.append(line.split(":", 1)[1].strip())
            if events and events[-1] in ("done", "failed"):
                break
    assert events and events[-1] in ("done", "failed")


# ------------------------------------------------------ IT-10..12 results features
def test_it10_receipt_issued_and_verified(http):
    res = upload(http, "image", png(seed=77), "x.png").json()
    receipt = call(http, "GET", f"/analyses/{res['analysis_id']}/receipt").json()
    ok = call(http, "POST", "/receipts/verify", json=receipt).json()
    assert ok["valid"] is True
    tampered = {**receipt, "verdict": "likely_real" if receipt["verdict"] != "likely_real" else "likely_fake"}
    assert call(http, "POST", "/receipts/verify", json=tampered).json()["valid"] is False


def test_it11_batch_runs_each_item_as_a_job(http):
    files = [("file", ("a.png", png(seed=11), "image/png")), ("file", ("b.wav", wav(2.0), "audio/wav")),
             ("file", ("notes.txt", b"not media", "text/plain"))]
    batch = call(http, "POST", "/analyze/batch", files=files).json()
    deadline = time.monotonic() + 300
    while batch["status"] != "done" and time.monotonic() < deadline:
        time.sleep(1)
        batch = call(http, "GET", f"/batches/{batch['batch_id']}").json()
    by = {i["index"]: i for i in batch["items"]}
    assert by[0]["status"] == "done" and by[1]["status"] == "done"
    assert by[2]["status"] == "failed" and by[2]["error"].startswith("Unsupported file format")


def test_it12_duplicate_detector(http):
    a = png(seed=5)
    files = [("files", ("a.png", a, "image/png")), ("files", ("b.png", a, "image/png")),
             ("files", ("c.png", png(seed=6), "image/png"))]
    r = call(http, "POST", "/duplicate-detection/compare", files=files)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["valid_images"] == 3 and len(body["exact_duplicate_groups"]) == 1


# ------------------------------------------------------ IT-13..15 errors and auth
@pytest.mark.parametrize(
    ("kind", "data", "status"),
    [("image", b"", 422), ("image", b"plain text, not an image" * 10, 415), ("audio", b"not audio" * 50, 415)],
    ids=["empty-image", "text-as-image", "text-as-audio"],
)
def test_it13_upload_validation_errors_are_plain_language(http, kind, data, status):
    r = upload(http, kind, data, "file.bin")
    assert r.status_code == status and set(r.json()) == {"error"} and "Traceback" not in r.text


def test_it14_unknown_ids_are_404(http):
    for path in (f"/analyses/{uuid.uuid4().hex}", f"/jobs/{uuid.uuid4().hex}", f"/batches/{uuid.uuid4().hex}"):
        assert call(http, "GET", path).status_code == 404


def test_it15_register_login_me_logout_revocation(http):
    """Auth across API + database + Redis (the revoked token is kept in Redis)."""
    email = f"it-{uuid.uuid4().hex[:10]}@example.org"
    password = "Integration-Test-" + uuid.uuid4().hex[:12] + "!"
    reg = call(http, "POST", "/auth/register", json={"email": email, "password": password, "role": "public"})
    assert reg.status_code in (200, 201), reg.text
    tok = call(http, "POST", "/auth/login", json={"email": email, "password": password}).json()["access_token"]
    auth = {"Authorization": f"Bearer {tok}"}
    assert call(http, "GET", "/auth/me", headers=auth).json()["email"] == email
    assert call(http, "POST", "/auth/logout", headers=auth).status_code == 200
    assert call(http, "GET", "/auth/me", headers=auth).status_code == 401


def test_it16_results_expose_evidence_and_summary(http):
    res = upload(http, "image", png(seed=909), "e.png").json()
    assert isinstance(res.get("evidence"), list) and isinstance(res.get("summary"), list) and res["summary"]
    assert json.dumps(res).count("e.png") == 0, "the file name must never be stored or echoed"
