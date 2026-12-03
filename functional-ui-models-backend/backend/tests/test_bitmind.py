"""Tests for direct BitMind Oracle integration (service + API routes + async video jobs)."""

from __future__ import annotations

import base64
import json
import os
import time
from pathlib import Path
from unittest.mock import Mock, patch

import pytest
import requests
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.errors import AnalysisError
from app.core.uploads import SavedUpload
from app.main import app
from app.preprocessing.media import ProbeResult
from app.services import bitmind
from tests.conftest import png_bytes


def _minimal_mp4_bytes() -> bytes:
    # Minimal ISO BMFF / MP4 ftyp header that filetype.guess() sniffs as video/mp4.
    return b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom" + b"\x00" * 64


def _tmp_files() -> list[Path]:
    tmp = Path(settings.tmp_dir)
    return [p for p in tmp.iterdir() if p.is_file()] if tmp.exists() else []


def _poll_bitmind_job(client: TestClient, job_id: str, timeout_s: float = 3.0) -> dict:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        resp = client.get(f"/api/v1/analyze/video/bitmind/jobs/{job_id}")
        assert resp.status_code == 200, resp.text
        body = resp.json()
        if body["status"] in ("done", "failed"):
            return body
        time.sleep(0.01)
    raise AssertionError(f"BitMind video job {job_id} did not finish within {timeout_s}s")


# ----------------------------------------------------------------- service unit tests
def test_analyze_image_uses_predefined_endpoint_and_headers(tmp_path):
    image = tmp_path / "photo.png"
    raw_bytes = b"\x89PNG\r\n\x1a\nfake"
    image.write_bytes(raw_bytes)
    saved = SavedUpload(str(image), "image", "image/png", len(raw_bytes))
    response = Mock(status_code=200)
    response.json.return_value = {"isAI": True, "confidence": 0.93, "similarity": 0.88}

    captured: dict = {}

    def post(url, **kwargs):
        captured["url"] = url
        captured["kwargs"] = kwargs
        return response

    with patch.object(bitmind.requests, "post", side_effect=post):
        out = bitmind.analyze_image(saved, "bm_secret_123")

    assert out["isAI"] is True
    assert captured["url"] == bitmind.IMAGE_ENDPOINT
    assert captured["kwargs"]["allow_redirects"] is False
    assert captured["kwargs"]["headers"] == {
        "Authorization": "Bearer bm_secret_123",
        "x-bitmind-application": "oracle-api",
    }
    expected_uri = f"data:image/png;base64,{base64.b64encode(raw_bytes).decode('ascii')}"
    assert captured["kwargs"]["json"] == {"image": expected_uri, "rich": True}


def test_analyze_video_direct_upload_under_10mb(tmp_path):
    video = tmp_path / "clip.mp4"
    video.write_bytes(b"video-bytes")
    saved = SavedUpload(str(video), "video", "video/mp4", 11)
    response = Mock(status_code=200)
    response.json.return_value = {"isAI": False, "confidence": 0.84}

    captured: dict = {}

    def post(url, **kwargs):
        captured["url"] = url
        captured["kwargs"] = kwargs
        return response

    with patch.object(bitmind.requests, "post", side_effect=post):
        out = bitmind.analyze_video(saved, "bm_secret_vid")

    assert out["isAI"] is False
    assert captured["url"] == bitmind.VIDEO_ENDPOINT
    assert captured["kwargs"]["data"] == {"rich": "true"}
    assert captured["kwargs"]["files"]["video"][0] == "video-upload.mp4"
    assert captured["kwargs"]["allow_redirects"] is False


def test_analyze_video_large_upload_uses_presigned_s3_flow(tmp_path):
    video = tmp_path / "large.mp4"
    video.write_bytes(b"large-video")
    saved = SavedUpload(str(video), "video", "video/mp4", bitmind.DIRECT_VIDEO_MAX_BYTES + 1)
    calls: list[tuple[str, dict]] = []

    def post(url, **kwargs):
        calls.append((url, kwargs))
        if url == bitmind.VIDEO_UPLOAD_URL_ENDPOINT:
            resp = Mock(status_code=200)
            resp.json.return_value = {
                "url": "https://s3.example.com/upload",
                "videoUrl": "https://cdn.example.com/uploads/large.mp4",
                "fields": {"key": "uploads/large.mp4", "policy": "abc"},
            }
            return resp
        if url == "https://s3.example.com/upload":
            return Mock(status_code=204)
        if url == bitmind.VIDEO_ENDPOINT:
            resp = Mock(status_code=200)
            resp.json.return_value = {"isAI": True, "confidence": 0.77}
            return resp
        raise AssertionError(f"Unexpected URL: {url}")

    with patch.object(bitmind.requests, "post", side_effect=post):
        out = bitmind.analyze_video(saved, "bm_secret_large")

    assert out["isAI"] is True
    assert [u for u, _ in calls] == [
        bitmind.VIDEO_UPLOAD_URL_ENDPOINT,
        "https://s3.example.com/upload",
        bitmind.VIDEO_ENDPOINT,
    ]
    # S3 presigned POST must not receive the BitMind Bearer token.
    assert "headers" not in calls[1][1]
    assert calls[1][1]["allow_redirects"] is False
    assert calls[2][1]["json"] == {
        "video": "https://cdn.example.com/uploads/large.mp4",
        "rich": True,
        "startTime": 0,
        "fps": 30,
    }


def test_analyze_video_limit_aligns_with_server_cap(tmp_path, monkeypatch):
    video = tmp_path / "huge.mp4"
    video.write_bytes(b"video")
    monkeypatch.setattr(settings, "max_video_mb", 100)
    assert bitmind.max_video_bytes() == 100 * 1024 * 1024

    saved = SavedUpload(str(video), "video", "video/mp4", bitmind.max_video_bytes() + 1)
    with pytest.raises(AnalysisError) as ctx:
        bitmind.analyze_video(saved, "bm_key")
    assert ctx.value.status_code == 413
    assert "100 MB" in ctx.value.message

    # Upstream 200 MB cap still holds even if server limit is raised above 200 MB.
    monkeypatch.setattr(settings, "max_video_mb", 300)
    assert bitmind.max_video_bytes() == 200 * 1024 * 1024


def test_rejects_non_https_presigned_upload_url(tmp_path):
    video = tmp_path / "large.mp4"
    video.write_bytes(b"large-video")
    saved = SavedUpload(str(video), "video", "video/mp4", bitmind.DIRECT_VIDEO_MAX_BYTES + 1)
    presign_resp = Mock(status_code=200)
    presign_resp.json.return_value = {
        "url": "http://127.0.0.1:8080/internal",
        "videoUrl": "https://cdn.example.com/video.mp4",
        "fields": {"key": "k"},
    }
    with patch.object(bitmind.requests, "post", return_value=presign_resp):
        with pytest.raises(AnalysisError) as ctx:
            bitmind.analyze_video(saved, "bm_key")
    assert ctx.value.status_code == 502


@pytest.mark.parametrize(
    ("label", "expected"),
    [
        ("not_ai", False),
        ("non-ai", False),
        ("human (no ai)", False),
        ("real", False),
        ("authentic", False),
        ("fake", True),
        ("synthetic", True),
        ("AI-generated", True),
    ],
)
def test_parse_bitmind_label_valid_and_negated_labels(label, expected):
    assert bitmind.parse_bitmind_label(label) is expected


@pytest.mark.parametrize(
    "bad_label",
    ["uncertain", "processing", "pending", "unknown", "inconclusive", "real or fake", "uncertain_ai", ""],
)
def test_parse_bitmind_label_rejects_ambiguous_or_processing_labels(tmp_path, bad_label):
    with pytest.raises(ValueError):
        bitmind.parse_bitmind_label(bad_label)

    video = tmp_path / "clip.mp4"
    video.write_bytes(b"video-bytes")
    saved = SavedUpload(str(video), "video", "video/mp4", 11)
    resp = Mock(status_code=200)
    resp.json.return_value = {"label": bad_label, "confidence": 0.9}
    with patch.object(bitmind.requests, "post", return_value=resp):
        with pytest.raises(AnalysisError) as ctx:
            bitmind.analyze_video(saved, "bm_key")
    assert ctx.value.status_code == 502


def test_error_mapping_never_exposes_api_key(tmp_path):
    secret = "bm_super_secret_token_xyz"
    image = tmp_path / "a.png"
    image.write_bytes(b"img")
    saved = SavedUpload(str(image), "image", "image/png", 3)

    for status_code, expected_status in [(401, 401), (403, 401), (429, 429), (500, 502)]:
        with patch.object(bitmind.requests, "post", return_value=Mock(status_code=status_code)):
            with pytest.raises(AnalysisError) as ctx:
                bitmind.analyze_image(saved, secret)
        assert ctx.value.status_code == expected_status
        assert secret not in ctx.value.message

    with patch.object(bitmind.requests, "post", side_effect=requests.Timeout("timed out")):
        with pytest.raises(AnalysisError) as ctx:
            bitmind.analyze_image(saved, secret)
    assert ctx.value.status_code == 504
    assert secret not in ctx.value.message

    with patch.object(bitmind.requests, "post", side_effect=requests.ConnectionError("dns fail")):
        with pytest.raises(AnalysisError) as ctx:
            bitmind.analyze_image(saved, secret)
    assert ctx.value.status_code == 502
    assert secret not in ctx.value.message

    bad_json = Mock(status_code=200)
    bad_json.json.side_effect = ValueError("not json")
    with patch.object(bitmind.requests, "post", return_value=bad_json):
        with pytest.raises(AnalysisError) as ctx:
            bitmind.analyze_image(saved, secret)
    assert ctx.value.status_code == 502

    missing_verdict = Mock(status_code=200)
    missing_verdict.json.return_value = {"confidence": 0.5}
    with patch.object(bitmind.requests, "post", return_value=missing_verdict):
        with pytest.raises(AnalysisError) as ctx:
            bitmind.analyze_image(saved, secret)
    assert ctx.value.status_code == 502


def test_rejects_unsupported_media_kind():
    saved = SavedUpload("unused.wav", "audio", "audio/wav", 10)
    with pytest.raises(AnalysisError) as ctx:
        bitmind.analyze_image(saved, "key")
    assert ctx.value.status_code == 415


# ----------------------------------------------------------------- API route integration tests
def test_image_route_full_upload_forwards_key_and_cleans_up():
    client = TestClient(app)
    secret = "bm_live_image_secret_abc"
    captured: dict = {}
    ok_resp = Mock(status_code=200)
    ok_resp.json.return_value = {"isAI": False, "confidence": 0.91, "similarity": 0.12}

    def post(url, **kwargs):
        captured["url"] = url
        captured["headers"] = kwargs.get("headers")
        return ok_resp

    with patch.object(bitmind.requests, "post", side_effect=post):
        r = client.post(
            "/api/v1/analyze/image/bitmind",
            files={"file": ("sample.png", png_bytes(), "image/png")},
            headers={"X-BitMind-Key": f"  {secret}  "},
        )

    assert r.status_code == 200, r.text
    assert r.json() == {"isAI": False, "confidence": 0.91, "similarity": 0.12}
    assert captured["url"] == bitmind.IMAGE_ENDPOINT
    assert captured["headers"] == {
        "Authorization": f"Bearer {secret}",
        "x-bitmind-application": "oracle-api",
    }
    assert secret not in r.text
    assert _tmp_files() == []


def test_image_route_cleans_up_temp_file_on_provider_failure():
    client = TestClient(app)
    secret = "bm_secret_fail_img"
    with patch.object(bitmind.requests, "post", side_effect=requests.Timeout("timeout")):
        r = client.post(
            "/api/v1/analyze/image/bitmind",
            files={"file": ("sample.png", png_bytes(), "image/png")},
            headers={"X-BitMind-Key": secret},
        )
    assert r.status_code == 504
    assert secret not in r.text
    assert _tmp_files() == []


def test_video_route_async_job_success_and_secret_non_persistence(infra, monkeypatch):
    client = TestClient(app)
    secret = "bm_secret_video_job_xyz"
    probe_ok = ProbeResult(duration_s=2.0, has_video=True, has_audio=False, width=320, height=240)
    monkeypatch.setattr("app.core.uploads.probe", lambda _p: probe_ok)

    captured: dict = {}
    ok_resp = Mock(status_code=200)
    ok_resp.json.return_value = {"label": "human (no ai)", "confidence": 0.87}

    def post(url, **kwargs):
        captured["url"] = url
        captured["headers"] = kwargs.get("headers")
        return ok_resp

    with patch.object(bitmind.requests, "post", side_effect=post):
        start_resp = client.post(
            "/api/v1/analyze/video/bitmind",
            files={"file": ("clip.mp4", _minimal_mp4_bytes(), "video/mp4")},
            headers={"X-BitMind-Key": secret},
        )
        assert start_resp.status_code == 202, start_resp.text
        job = start_resp.json()
        final = _poll_bitmind_job(client, job["job_id"])

    assert final["status"] == "done"
    assert final["result"] == {"label": "human (no ai)", "confidence": 0.87}
    assert captured["headers"]["Authorization"] == f"Bearer {secret}"

    # Verify Redis job state never stored the API key and temp upload was deleted.
    stored = infra.get(f"bitmind:job:{job['job_id']}")
    assert stored is not None
    assert secret not in str(stored)
    assert _tmp_files() == []


def test_video_route_async_job_propagates_errors_and_cleans_up(monkeypatch):
    client = TestClient(app)
    secret = "bm_secret_video_fail_xyz"
    probe_ok = ProbeResult(duration_s=2.0, has_video=True, has_audio=False, width=320, height=240)
    monkeypatch.setattr("app.core.uploads.probe", lambda _p: probe_ok)

    with patch.object(bitmind.requests, "post", return_value=Mock(status_code=401)):
        start_resp = client.post(
            "/api/v1/analyze/video/bitmind",
            files={"file": ("clip.mp4", _minimal_mp4_bytes(), "video/mp4")},
            headers={"X-BitMind-Key": secret},
        )
        assert start_resp.status_code == 202
        final = _poll_bitmind_job(client, start_resp.json()["job_id"])

    assert final["status"] == "failed"
    assert final["status_code"] == 401
    assert "rejected the API key" in final["error"]
    assert secret not in final["error"]
    assert _tmp_files() == []

    # Invalid / unknown job ID returns 404.
    assert client.get("/api/v1/analyze/video/bitmind/jobs/not-a-uuid").status_code == 404
    assert client.get("/api/v1/analyze/video/bitmind/jobs/" + ("0" * 32)).status_code == 404


def test_bitmind_routes_enforce_rate_limits(monkeypatch):
    client = TestClient(app)
    monkeypatch.setattr(settings, "rl_fast_per_min", 1)
    monkeypatch.setattr(settings, "rl_video_per_10min", 1)
    probe_ok = ProbeResult(duration_s=2.0, has_video=True, has_audio=False, width=320, height=240)
    monkeypatch.setattr("app.core.uploads.probe", lambda _p: probe_ok)

    img_ok = Mock(status_code=200)
    img_ok.json.return_value = {"isAI": False, "confidence": 0.9}
    vid_ok = Mock(status_code=200)
    vid_ok.json.return_value = {"isAI": True, "confidence": 0.85}

    with patch.object(bitmind.requests, "post", return_value=img_ok):
        r1 = client.post(
            "/api/v1/analyze/image/bitmind",
            files={"file": ("a.png", png_bytes(), "image/png")},
            headers={"X-BitMind-Key": "bm_key"},
        )
        assert r1.status_code == 200
        r2 = client.post(
            "/api/v1/analyze/image/bitmind",
            files={"file": ("a.png", png_bytes(), "image/png")},
            headers={"X-BitMind-Key": "bm_key"},
        )
        assert r2.status_code == 429
        assert int(r2.headers["Retry-After"]) >= 1

    with patch.object(bitmind.requests, "post", return_value=vid_ok):
        v1 = client.post(
            "/api/v1/analyze/video/bitmind",
            files={"file": ("v.mp4", _minimal_mp4_bytes(), "video/mp4")},
            headers={"X-BitMind-Key": "bm_key"},
        )
        assert v1.status_code == 202
        _poll_bitmind_job(client, v1.json()["job_id"])
        v2 = client.post(
            "/api/v1/analyze/video/bitmind",
            files={"file": ("v.mp4", _minimal_mp4_bytes(), "video/mp4")},
            headers={"X-BitMind-Key": "bm_key"},
        )
        assert v2.status_code == 429
        assert int(v2.headers["Retry-After"]) >= 1


def test_bitmind_routes_validate_key_and_format(monkeypatch):
    client = TestClient(app)
    monkeypatch.setattr(settings, "rate_limit_enabled", False)
    for path in ("/api/v1/analyze/image/bitmind", "/api/v1/analyze/video/bitmind"):
        # Missing / whitespace / oversized / newline keys -> 422
        for bad_key in ("   ", "x" * 513):
            r = client.post(
                path,
                files={"file": ("a.bin", b"payload", "application/octet-stream")},
                headers={"X-BitMind-Key": bad_key},
            )
            assert r.status_code == 422
            assert "BitMind API key" in r.json()["error"]

        # Unsupported file format -> 415
        r2 = client.post(
            path,
            files={"file": ("notes.txt", b"hello world", "text/plain")},
            headers={"X-BitMind-Key": "valid-key"},
        )
        assert r2.status_code == 415


def test_video_route_cleans_up_if_thread_submit_fails(monkeypatch):
    client = TestClient(app, raise_server_exceptions=False)
    probe_ok = ProbeResult(duration_s=2.0, has_video=True, has_audio=False, width=320, height=240)
    monkeypatch.setattr("app.core.uploads.probe", lambda _p: probe_ok)
    monkeypatch.setattr(
        bitmind._VIDEO_EXECUTOR, "submit", Mock(side_effect=RuntimeError("executor down"))
    )
    r = client.post(
        "/api/v1/analyze/video/bitmind",
        files={"file": ("v.mp4", _minimal_mp4_bytes(), "video/mp4")},
        headers={"X-BitMind-Key": "bm_key"},
    )
    assert r.status_code == 500
    assert os.listdir(settings.tmp_dir) == [] if os.path.exists(settings.tmp_dir) else True


def test_video_job_recovers_when_owner_process_lease_is_missing(infra):
    client = TestClient(app)
    abandoned_id = "a" * 32
    infra.set(
        f"{bitmind._JOB_KEY_PREFIX}{abandoned_id}",
        json.dumps(
            {
                "job": {
                    "job_id": abandoned_id,
                    "status": "running",
                    "stage": "analysing",
                    "result": None,
                    "error": None,
                    "status_code": None,
                },
                "owner": "dead-worker-1",
            }
        ),
        ex=300,
    )

    resp = client.get(f"/api/v1/analyze/video/bitmind/jobs/{abandoned_id}")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "failed"
    assert body["status_code"] == 503
    assert "restarted" in body["error"]

    # Subsequent reads see the recovered terminal state persisted in Redis.
    stored = json.loads(infra.get(f"{bitmind._JOB_KEY_PREFIX}{abandoned_id}"))
    assert stored["job"]["status"] == "failed"
    assert stored["owner"] is None


def test_video_job_capacity_shared_across_instances_and_lease_cleanup(infra, tmp_path):
    peer_key = f"{bitmind._PROC_KEY_PREFIX}peer-instance"
    infra.set(peer_key, json.dumps({"active": bitmind._MAX_ACTIVE_VIDEO_JOBS}), ex=60)

    with pytest.raises(bitmind.QueueFull):
        bitmind.ensure_video_job_capacity()

    tmp_video = tmp_path / "queued.mp4"
    tmp_video.write_bytes(b"mp4bytes")
    saved = SavedUpload(str(tmp_video), "video", "video/mp4", 8)
    with pytest.raises(bitmind.QueueFull):
        bitmind.start_video_job(saved, "bm_key")
    assert not tmp_video.exists()

    # Local process lease cleanup removes this instance's lease key cleanly.
    infra.set(bitmind._lease_key(), json.dumps({"active": 1}), ex=30)
    bitmind.clear_process_lease()
    assert infra.get(bitmind._lease_key()) is None
