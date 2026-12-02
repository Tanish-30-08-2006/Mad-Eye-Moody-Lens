"""D2 content-hash result cache (docs/features/04-performance.md, "Tests").

* the same file twice -> one worker task, the second answer is marked ``details.cached``;
* different bytes (same name) -> no hit;
* a changed model pin, policy or pipeline version -> re-analysis;
* video: a hit returns a job that is already done, and polls keep the cached flag;
* privacy: Redis holds an HMAC, never the raw file hash, and never the result;
* a hit never stores the upload; an expired analysis is a miss, not an error.
"""

from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import settings
from app.db.models import Analysis
from app.db.session import session_scope
from app.services import cache
from app.services import pipelines as pipelines_mod
from tests.conftest import png_bytes, wav_bytes


@pytest.fixture
def runs(monkeypatch):
    """Count real pipeline runs (one per worker task)."""
    counter = {"image": 0, "audio": 0, "video": 0}
    for kind in counter:
        original = pipelines_mod.RUNNERS[kind]

        def wrapped(*a, _orig=original, _kind=kind, **kw):
            counter[_kind] += 1
            return _orig(*a, **kw)

        monkeypatch.setitem(pipelines_mod.RUNNERS, kind, wrapped)
    return counter


def _post(client, kind: str, data: bytes, name: str, mime: str):
    r = client.post(f"/api/v1/analyze/{kind}", files={"file": (name, data, mime)})
    assert r.status_code in (200, 202), r.text
    return r.json()


def test_same_image_twice_runs_once(client, runs, store_root):
    data = png_bytes((80, 80))
    first = _post(client, "image", data, "a.png", "image/png")
    second = _post(client, "image", data, "renamed.png", "image/png")
    assert runs["image"] == 1
    assert "cached" not in first["details"] and second["details"]["cached"] is True
    assert second["analysis_id"] == first["analysis_id"]
    assert {k: v for k, v in second.items() if k != "details"} == {k: v for k, v in first.items() if k != "details"}
    uploads = store_root / "uploads"
    assert not uploads.exists() or not any(p.is_file() for p in uploads.rglob("*"))  # a hit stores nothing


def test_different_bytes_same_name_is_a_miss(client, runs):
    _post(client, "image", png_bytes((80, 80)), "a.png", "image/png")
    _post(client, "image", png_bytes((81, 80)), "a.png", "image/png")
    assert runs["image"] == 2


def test_audio_is_cached_too(client, runs):
    data = wav_bytes(2.0)
    _post(client, "audio", data, "a.wav", "audio/wav")
    assert _post(client, "audio", data, "b.wav", "audio/wav")["details"]["cached"] is True
    assert runs["audio"] == 1


@pytest.mark.parametrize(
    ("setting", "value"),
    [
        ("image_model_revision", "abc123"),  # a new pinned model
        ("evidence_policy", "provenance_override"),
        ("band_high", 0.7),
        ("forensics_enabled", ["c2pa"]),
    ],
)
def test_config_changes_invalidate(client, runs, monkeypatch, setting, value):
    data = png_bytes((80, 80))
    _post(client, "image", data, "a.png", "image/png")
    monkeypatch.setattr(settings, setting, value)
    assert "cached" not in _post(client, "image", data, "a.png", "image/png")["details"]
    assert runs["image"] == 2


def test_pipeline_version_bump_invalidates(client, runs, monkeypatch):
    data = png_bytes((80, 80))
    _post(client, "image", data, "a.png", "image/png")
    monkeypatch.setattr(cache, "PIPELINE_VERSION", "next")
    _post(client, "image", data, "a.png", "image/png")
    assert runs["image"] == 2


def test_disabled_cache(client, runs, monkeypatch):
    monkeypatch.setattr(settings, "result_cache_enabled", False)
    data = png_bytes((80, 80))
    _post(client, "image", data, "a.png", "image/png")
    _post(client, "image", data, "a.png", "image/png")
    assert runs["image"] == 2


def test_redis_holds_only_an_hmac_and_an_id(client, infra):
    data = png_bytes((80, 80))
    body = _post(client, "image", data, "a.png", "image/png")
    raw_hash = hashlib.sha256(data).hexdigest()
    keys = [k for k in infra.keys("rc:*")]
    assert len(keys) == 1 and raw_hash not in keys[0]
    assert infra.get(keys[0]) == body["analysis_id"]  # an id, not the result
    assert 0 < infra.ttl(keys[0]) <= settings.result_retention_days * 86400
    # A different secret can't reproduce the key from the file hash.
    assert keys[0] == f"rc:{cache.cache_key('image', raw_hash)}"


def test_expired_analysis_is_a_miss(client, runs):
    data = png_bytes((80, 80))
    first = _post(client, "image", data, "a.png", "image/png")
    with session_scope() as s:
        s.get(Analysis, uuid.UUID(hex=first["analysis_id"])).expires_at = datetime.now(UTC) - timedelta(seconds=1)
    again = _post(client, "image", data, "a.png", "image/png")
    assert runs["image"] == 2 and "cached" not in again["details"]


def test_failed_analysis_is_not_cached(client, runs):
    from app.detectors.registry import get_registry

    get_registry()["face"].faces = False
    data = b"\x00" * 10
    for _ in range(2):
        r = client.post("/api/v1/analyze/image", files={"file": ("x.png", data, "image/png")})
        assert r.status_code == 415
    assert runs["image"] == 0


def test_video_hit_returns_a_done_job(client, runs, mp4_bytes):
    first = _post(client, "video", mp4_bytes, "clip.mp4", "video/mp4")
    done = client.get(f"/api/v1/jobs/{first['job_id']}").json()
    assert done["status"] == "done" and "cached" not in done["result"]["details"]

    second = _post(client, "video", mp4_bytes, "again.mp4", "video/mp4")
    assert runs["video"] == 1
    assert second["status"] == "done" and second["job_id"] != first["job_id"]
    assert second["result"]["details"]["cached"] is True
    polled = client.get(f"/api/v1/jobs/{second['job_id']}").json()
    assert polled["result"]["details"]["cached"] is True
    assert polled["result"]["analysis_id"] == done["result"]["analysis_id"]


def test_reddit_style_caller_without_a_hash(client, runs, tmp_path):
    """The Reddit host brain builds SavedUpload itself (no sha256): dispatch hashes the file."""
    from app.core.uploads import SavedUpload
    from app.services import dispatch

    data = png_bytes((80, 80))
    _post(client, "image", data, "a.png", "image/png")
    path = tmp_path / "x"
    path.write_bytes(data)
    result = dispatch.run_fast(SavedUpload(path=str(path), kind="image", mime="image/png", size=len(data)))
    assert result.details["cached"] is True and runs["image"] == 1
    assert not path.exists()  # temp upload removed on a hit
