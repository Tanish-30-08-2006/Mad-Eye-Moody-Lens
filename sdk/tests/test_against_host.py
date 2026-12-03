"""Contract test: the SDK against the real host API, in process (stub detectors).

Uses the host backend (functional-ui-models-backend/backend) with eager Celery, SQLite and
fakeredis, like the host's own suite and the Telegram bot's contract test. Also checks the
SDK's TypedDicts against the host's Pydantic models, so a new server field fails here.
Skipped when the host or its dependencies are not importable (run with the host's venv).
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest

HOST = Path(__file__).resolve().parents[2] / "functional-ui-models-backend" / "backend"
_TMP = tempfile.mkdtemp(prefix="mml-sdk-test-")
os.environ.update(
    {
        "MML_ENV": "test",
        "MML_DETECTOR_BACKEND": "stub",
        "MML_DATABASE_URL": f"sqlite:///{_TMP}/t.db",
        "MML_REDIS_URL": "redis://unused:6379/0",
        "MML_STORAGE_BACKEND": "local",
        "MML_STORAGE_ROOT": f"{_TMP}/store",
        "MML_TMP_DIR": f"{_TMP}/tmp",
    }
)
if str(HOST) not in sys.path:
    sys.path.append(str(HOST))
for mod in ("fakeredis", "sqlalchemy", "soundfile", "celery", "PIL", "numpy"):
    pytest.importorskip(mod)
pytest.importorskip("app.main")  # the host package

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
from PIL import Image  # noqa: E402

from mml_sdk import types as sdk_types  # noqa: E402
from mml_sdk.client import ApiError, MoodyLensClient  # noqa: E402
from mml_sdk.webhooks import parse_webhook  # noqa: E402


@pytest.fixture
def sdk(tmp_path):
    import fakeredis
    from app.core import redis as redis_mod
    from app.core import storage as storage_mod
    from app.core.config import settings
    from app.db import session as session_mod
    from app.db.models import Base
    from app.detectors.registry import get_registry
    from app.main import app
    from app.services import heartbeat
    from app.worker.celery_app import celery_app
    from fastapi.testclient import TestClient
    from sqlalchemy import create_engine
    from sqlalchemy.pool import StaticPool

    celery_app.conf.update(task_always_eager=True, task_eager_propagates=False)
    redis_mod.set_redis(fakeredis.FakeRedis(decode_responses=True))
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session_mod.set_engine(engine)
    storage_mod.set_storage(storage_mod.LocalStorage(str(tmp_path / "store")))
    settings.tmp_dir = str(tmp_path / "tmp")
    get_registry.cache_clear()
    models = {k: {"name": d.name, "revision": "stub", "loaded": True} for k, d in get_registry().items()}
    heartbeat.publish("sdk-fast", ["inference.fast"], models)
    heartbeat.publish("sdk-video", ["inference.video", "maintenance"], models)
    with MoodyLensClient(http=TestClient(app), sleep=lambda s: None) as client:
        yield client
    redis_mod.set_redis(None)
    session_mod.set_engine(None)
    storage_mod.set_storage(None)


@pytest.fixture
def png(tmp_path):
    path = tmp_path / "photo.png"
    Image.new("RGB", (96, 96), (120, 30, 200)).save(path, "PNG")
    return path


def test_image_and_audio(sdk, png, tmp_path):
    wav = tmp_path / "voice.wav"
    t = np.linspace(0, 5, 16000 * 5, endpoint=False)
    sf.write(wav, (0.1 * np.sin(2 * np.pi * 220 * t)).astype("float32"), 16000)
    image, audio = sdk.analyze(png), sdk.analyze(wav)
    assert image["media_type"] == "image" and image["verdict"] == "likely_fake"  # stub image score 0.9
    assert audio["details"]["duration_s"] == 5.0 and audio["segments"]
    assert sdk.analysis(image["analysis_id"])["scores"] == image["scores"]
    assert sdk.ready()[0] is True and {m["key"] for m in sdk.models()} >= {"image", "face", "audio"}


def test_the_servers_own_messages_come_through(sdk, tmp_path):
    fake = tmp_path / "fake.png"
    fake.write_bytes(b"\x89PNG\r\n\x1a\n" + b"not really a png")
    with pytest.raises(ApiError) as exc:
        sdk.analyze_image(fake)
    assert exc.value.status in (415, 422) and exc.value.message
    with pytest.raises(ApiError, match="Analysis not found.") as missing:
        sdk.analysis("0" * 32)
    assert missing.value.status == 404


def test_receipt_round_trip(sdk, png):
    result = sdk.analyze(png)
    receipt = sdk.receipt(result["analysis_id"])
    assert sdk.verify_receipt(receipt)["valid"] is True
    assert sdk.verify_receipt({**receipt, "verdict": "likely_real"})["valid"] is False


@pytest.fixture
def mp4(tmp_path):
    if not shutil.which("ffmpeg"):
        pytest.skip("ffmpeg not installed")
    out = tmp_path / "clip.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=duration=2:size=320x240:rate=12",
         "-c:v", "libx264", "-pix_fmt", "yuv420p", str(out)],
        check=True,
    )  # fmt: skip
    return out


def test_video_wait_and_events(sdk, mp4):
    result = sdk.analyze(mp4)  # eager Celery: the job is already done at the first poll
    assert result["media_type"] == "video" and result["details"]["tracks"]
    job = sdk.start_video(mp4)
    events = list(sdk.stream_events(job["job_id"]))
    assert events[-1]["event"] == "done" and events[-1]["job"]["result"]["media_type"] == "video"


@pytest.mark.parametrize(
    ("typed", "model"),
    [
        ("AnalysisResult", "AnalysisResult"),
        ("JobStatus", "JobStatus"),
        ("Evidence", "Evidence"),
        ("SummaryItem", "SummaryItem"),
        ("ModelScore", "ModelScore"),
        ("Segment", "Segment"),
        ("Receipt", "Receipt"),
        ("ReceiptCheck", "ReceiptCheck"),
        ("ModelInfo", "ModelInfo"),
        ("BatchItem", "BatchItem"),
        ("BatchStatus", "BatchStatus"),
        ("UrlRequest", "UrlRequest"),
        ("Features", "Features"),
        ("WebhookSecret", "WebhookSecret"),
    ],
)
def test_typed_dicts_match_the_server_schemas(typed, model):
    from app import schemas

    sdk_fields = set(getattr(sdk_types, typed).__annotations__)
    server_fields = set(getattr(schemas, model).model_fields)
    assert sdk_fields == server_fields, f"{typed}: add {server_fields - sdk_fields}, drop {sdk_fields - server_fields}"


def test_batch_round_trip(sdk, png, tmp_path):
    notes = tmp_path / "notes.txt"
    notes.write_text("not media")
    status = sdk.wait_batch(sdk.start_batch([png, notes])["batch_id"])
    first, second = sorted(status["items"], key=lambda i: i["index"])
    assert first["status"] == "done" and first["result"]["media_type"] == "image"
    assert second["status"] == "failed" and second["error"]
    assert sdk.features()["batch_max"] >= 2


def test_links_through_the_real_api(sdk, png, monkeypatch):
    from app.core import fetch
    from app.core.config import settings

    with pytest.raises(ApiError, match="turned off") as off:
        sdk.start_url("https://example.com/a.png")
    assert off.value.status == 403

    monkeypatch.setattr(settings, "url_fetch_enabled", True)

    def serve_png(url, max_bytes):  # the downloader itself is covered by the host's test_fetch.py
        data = png.read_bytes()
        target = os.path.join(settings.tmp_dir, "dl")
        os.makedirs(settings.tmp_dir, exist_ok=True)
        with open(target, "wb") as fh:
            fh.write(data)
        return fetch.Download(path=target, size=len(data), sha256="0" * 64)

    monkeypatch.setattr(fetch, "fetch", serve_png)
    assert sdk.analyze_url("https://example.com/a.png")["media_type"] == "image"


def test_webhook_secret_and_signature_match_the_server(sdk, monkeypatch):
    """E2: the SDK verifies exactly what the server signs (two independent implementations)."""
    from app.core.config import settings
    from app.services import webhooks as server

    with pytest.raises(ApiError, match="not enabled") as off:
        sdk.webhook_secret()
    assert off.value.status == 422
    monkeypatch.setattr(settings, "webhooks_enabled", True)
    with pytest.raises(ApiError, match="API key") as anon:
        sdk.webhook_secret()
    assert anon.value.status == 403
    monkeypatch.setattr(settings, "api_keys", ["sdk-key"])
    keyed = MoodyLensClient(api_key="sdk-key", http=sdk._http, sleep=lambda s: None)
    secret = keyed.webhook_secret()
    assert secret["secret"] == server.secret_for_api_key("sdk-key")
    body = b'{"job_id": "j", "status": "done"}'
    sig = server.sign(secret["secret"], 1_800_000_000, body)
    headers = {"x-mml-timestamp": "1800000000", "x-mml-signature": sig}
    assert parse_webhook(body, headers, secret["secret"], now=1_800_000_010)["job_id"] == "j"
