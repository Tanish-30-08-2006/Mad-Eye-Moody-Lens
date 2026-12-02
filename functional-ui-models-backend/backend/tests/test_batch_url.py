"""E4 through the API: POST /analyze/batch, GET /batches/{id}, POST /analyze/url, GET /features.

Eager Celery runs every job at enqueue time, so a batch is already finished when the
POST returns. The URL tests replace the downloader (tests/test_fetch.py covers it), so
they are about what the API does with the bytes: validation, jobs, privacy, limits.
"""

from __future__ import annotations

import json
import os
import uuid

import pytest

from app.core import fetch
from app.core.config import settings
from app.db.models import Analysis
from app.db.session import session_scope
from app.detectors.registry import get_registry
from tests.conftest import png_bytes, wav_bytes

URL = "https://media.example.com/private/token-abc123/photo.png"


def _batch(client, *files: tuple[str, bytes]):  # noqa: ANN202
    return client.post(
        "/api/v1/analyze/batch", files=[("file", (name, data, "application/octet-stream")) for name, data in files]
    )


# ------------------------------------------------------------------ features
def test_features_say_what_this_server_allows(client, monkeypatch):
    body = client.get("/api/v1/features").json()
    assert body == {
        "api_version": "1.9",
        "url_analysis": False,
        "batch_max": settings.batch_max,
        "aggregation": "max",
        "max_mb": {"image": 10, "audio": 25, "video": 100},
        "webhooks": False,  # API 1.5 (E2)
        "browser_model": None,  # API 1.8 (F3): no in-browser export configured
    }
    monkeypatch.setattr(settings, "url_fetch_enabled", True)
    assert client.get("/api/v1/features").json()["url_analysis"] is True


# -------------------------------------------------------------------- batch
def test_a_mixed_batch_runs_every_item_as_a_job(client, mp4_bytes, infra):
    r = _batch(client, ("holiday.png", png_bytes()), ("voice.wav", wav_bytes(5)), ("clip.mp4", mp4_bytes))
    assert r.status_code == 202, r.text
    batch = r.json()
    assert batch["status"] == "done" and (batch["total"], batch["done"], batch["failed"]) == (3, 3, 0)
    assert batch["progress"] == 1.0
    items = batch["items"]
    assert [(i["index"], i["media_type"], i["status"]) for i in items] == [
        (0, "image", "done"),
        (1, "audio", "done"),
        (2, "video", "done"),
    ]
    assert items[0]["result"]["verdict"] == "likely_fake" and items[1]["result"]["details"]["duration_s"] == 5.0
    assert items[2]["result"]["details"]["frames_sampled"] == settings.video_frames
    # Each item is an ordinary job, and the batch view is a live read of them.
    assert client.get(f"/api/v1/jobs/{items[0]['job_id']}").json()["result"] == items[0]["result"]
    assert client.get(f"/api/v1/batches/{batch['batch_id']}").json() == batch
    # No file names are kept anywhere for the batch.
    stored = json.dumps({k: infra.get(k) for k in infra.keys("batch:*")})
    assert "holiday" not in stored and "voice" not in stored


def test_a_refused_file_fails_alone_with_its_message(client):
    r = _batch(client, ("a.png", png_bytes()), ("notes.txt", b"just some text, not media"), ("empty.png", b""))
    batch = r.json()
    assert r.status_code == 202 and (batch["done"], batch["failed"]) == (1, 2)
    by_index = {i["index"]: i for i in batch["items"]}
    assert by_index[0]["status"] == "done"
    assert by_index[1] == {**by_index[1], "status": "failed", "job_id": None,
                           "error": "Unsupported file format. Use an image, audio or video file."}  # fmt: skip
    assert by_index[2]["status"] == "failed" and by_index[2]["error"] == "The uploaded file is empty."


def test_a_file_over_its_kinds_cap_is_refused(client, monkeypatch):
    monkeypatch.setattr(settings, "max_image_mb", 0)  # the batch streams under the largest cap, then applies the kind's
    item = _batch(client, ("a.png", png_bytes())).json()["items"][0]
    assert item["error"] == "File is larger than 0 MB."


def test_too_many_files(client, monkeypatch):
    monkeypatch.setattr(settings, "batch_max", 2)
    r = _batch(client, *[("a.png", png_bytes())] * 3)
    assert r.status_code == 422 and r.json() == {"error": "Send at most 2 files at once."}


def test_each_item_counts_against_the_rate_limit(client, monkeypatch):
    monkeypatch.setattr(settings, "rl_fast_per_min", 2)
    r = _batch(client, *[("a.png", png_bytes())] * 3)
    assert r.status_code == 429 and "Retry-After" in r.headers


def test_a_full_queue_refuses_the_whole_batch_before_storing(client, monkeypatch, store_root):
    monkeypatch.setattr(settings, "max_queue_depth", 0)
    r = _batch(client, ("a.png", png_bytes()))
    assert r.status_code == 503 and r.json()["error"] == "The server is busy. Try again in a minute."
    assert not (store_root / "uploads").exists() or not any((store_root / "uploads").rglob("*"))


def test_non_media_items_are_refused_before_touching_the_disk(client, monkeypatch, store_root):
    import app.api.routes as routes

    spooled: list[str] = []
    real = routes.save_upload_any

    async def spy(upload):  # noqa: ANN001, ANN202
        spooled.append(upload.filename or "")
        return await real(upload)

    monkeypatch.setattr(routes, "save_upload_any", spy)
    r = _batch(client, ("notes.txt", b"just some text, not media" * 1000), ("a.png", png_bytes()))
    items = {i["index"]: i for i in r.json()["items"]}
    assert items[0]["status"] == "failed" and items[0]["error"].startswith("Unsupported file format")
    assert items[1]["status"] == "done"
    assert spooled == ["a.png"]  # only the real image was written to disk


def test_non_media_items_still_count_against_the_rate_limit(client, monkeypatch):
    monkeypatch.setattr(settings, "rl_fast_per_min", 2)
    r = _batch(client, *[("notes.txt", b"not media")] * 3)
    assert r.status_code == 429 and "Retry-After" in r.headers


@pytest.mark.parametrize("batch_id", [uuid.uuid4().hex, "not-a-batch", "f" * 300])
def test_unknown_batches(client, batch_id):
    r = client.get(f"/api/v1/batches/{batch_id}")
    assert r.status_code == 404 and r.json() == {"error": "Batch not found."}


def test_a_failed_image_job_reports_the_pipeline_message(client, monkeypatch):
    def broken(img):  # noqa: ANN001, ANN202
        from app.core.errors import AnalysisError

        raise AnalysisError("Could not decode the image.", 422)

    monkeypatch.setattr(get_registry()["image"], "predict_pil", broken)
    item = _batch(client, ("a.png", png_bytes())).json()["items"][0]
    assert item["status"] == "failed" and item["error"] == "Could not decode the image."


def test_identical_files_in_a_batch_reuse_the_first_result(client):
    items = _batch(client, ("a.png", png_bytes()), ("b.png", png_bytes())).json()["items"]
    first, second = (i["result"] for i in items)
    assert second["analysis_id"] == first["analysis_id"] and second["details"]["cached"] is True


# ---------------------------------------------------------------------- url
@pytest.fixture
def links(monkeypatch, tmp_path):
    """URL analysis on, with the downloader replaced by one that serves ``served["bytes"]``."""
    monkeypatch.setattr(settings, "url_fetch_enabled", True)
    served: dict = {"bytes": png_bytes(), "calls": []}

    def fake_fetch(url: str, max_bytes: int) -> fetch.Download:
        served["calls"].append((url, max_bytes))
        os.makedirs(settings.tmp_dir, exist_ok=True)
        path = os.path.join(settings.tmp_dir, uuid.uuid4().hex)
        with open(path, "wb") as fh:
            fh.write(served["bytes"])
        return fetch.Download(path=path, size=len(served["bytes"]), sha256=uuid.uuid4().hex * 2)

    monkeypatch.setattr(fetch, "fetch", fake_fetch)
    return served


def _url(client, body: object):  # noqa: ANN202
    data = body if isinstance(body, bytes) else json.dumps(body).encode()
    return client.post("/api/v1/analyze/url", content=data, headers={"Content-Type": "application/json"})


def test_url_analysis_is_off_by_default(client):
    r = _url(client, {"url": URL})
    assert r.status_code == 403 and "turned off" in r.json()["error"]


def test_a_link_becomes_a_job_and_leaves_nothing_behind(client, links, infra):
    r = _url(client, {"url": URL})
    assert r.status_code == 202, r.text
    job = r.json()
    assert job["status"] == "done" and job["result"]["media_type"] == "image"
    assert links["calls"] == [(URL, 100 * 1024 * 1024)]  # no kind given: the largest cap, then the image cap
    assert os.listdir(settings.tmp_dir) == []
    # The URL is used for the download only.
    with session_scope() as s:
        row = s.get(Analysis, uuid.UUID(hex=job["result"]["analysis_id"]))
        stored = json.dumps([row.details, row.evidence, row.summary, row.scores])
    stored += json.dumps({k: infra.type(k) == "string" and infra.get(k) for k in infra.keys("*")})
    assert "token-abc123" not in stored and "media.example.com" not in stored


def test_a_kind_given_up_front_sets_the_cap_and_is_enforced(client, links):
    r = _url(client, {"url": URL, "media_type": "audio"})
    assert r.status_code == 415 and r.json() == {"error": "Unsupported audio format."}  # the bytes are a PNG
    assert links["calls"][0][1] == 25 * 1024 * 1024
    links["bytes"] = wav_bytes(5)
    assert _url(client, {"url": URL, "media_type": "audio"}).json()["result"]["details"]["duration_s"] == 5.0


def test_a_downloaded_non_media_file_is_refused(client, links):
    links["bytes"] = b"<html>a web page, not a file</html>"
    r = _url(client, {"url": URL})
    assert r.status_code == 415 and os.listdir(settings.tmp_dir) == []


@pytest.mark.parametrize(
    "body",
    [b"not json", b"[]", b"{}", json.dumps({"url": URL, "extra": 1}).encode(), json.dumps({"url": 5}).encode()],
)
def test_malformed_bodies(client, links, body):
    r = _url(client, body)
    assert r.status_code == 422 and r.json()["error"].startswith("Send a link as JSON")


def test_the_fetchers_refusal_reaches_the_user(client, monkeypatch):
    monkeypatch.setattr(settings, "url_fetch_enabled", True)
    r = _url(client, {"url": "https://localhost/admin"})  # the real fetcher: localhost resolves to loopback
    assert r.status_code == 403 and "private or local network" in r.json()["error"]


def test_links_have_their_own_rate_limit(client, links, monkeypatch):
    monkeypatch.setattr(settings, "rl_url_per_10min", 1)
    assert _url(client, {"url": URL}).status_code == 202
    r = _url(client, {"url": URL})
    assert r.status_code == 429 and len(links["calls"]) == 1  # refused before downloading


def test_an_image_job_has_no_video_stages(client, links):
    job = _url(client, {"url": URL}).json()
    assert job["stage"] is None and job["progress"] == 1.0
