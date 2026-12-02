"""Mutation-guided tests for decision and security contracts; no model weights."""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import io
import pickle
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock

import imagehash
import pytest
from fastapi import Request, UploadFile
from PIL import Image

from app.core import errors, ratelimit, uploads
from app.core.config import settings
from app.detectors.base import Detector, check_label_map, fake_prob_from_scores
from app.schemas import ModelScore
from app.services import duplicate_detector as duplicates
from app.services.verdict import aggregate


def png(size=(2, 3)):
    buffer = io.BytesIO()
    Image.new("RGB", size, (12, 34, 56)).save(buffer, "PNG")
    return buffer.getvalue()


def upload(data, name="sample.png"):
    return UploadFile(file=io.BytesIO(data), filename=name)


def request(headers=None, client=("203.0.113.7", 80)):
    return Request({"type": "http", "headers": [(k.encode(), v.encode()) for k, v in (headers or {}).items()], "client": client})


def test_weighted_fallback_and_output_precision(monkeypatch):
    monkeypatch.setattr(settings, "aggregation", "weighted")
    monkeypatch.setattr(settings, "aggregation_weights", {"ai_generated_image": 3.0})
    scores = [ModelScore(model="a", task="ai_generated_image", fake_probability=0.12345),
              ModelScore(model="b", task="face_manipulation", fake_probability=0.8)]
    assert aggregate(scores) == 0.2926
    # Settings currently permits negative weights; aggregation still promises [0, 1].
    monkeypatch.setattr(settings, "aggregation_weights", {"ai_generated_image": -1.0, "face_manipulation": 2.0})
    assert aggregate(scores) == 1.0


def test_label_probability_clamps_and_lazy_loading():
    assert fake_prob_from_scores([{"label": "fake", "score": 1.2}]) == 1.0
    for labels in [{}, {0: "real", 1: "human"}]:
        with pytest.raises(ValueError):
            check_label_map(labels)

    class CountingDetector(Detector):
        def __init__(self):
            super().__init__()
            self.calls = 0

        def load(self):
            self.calls += 1

    detector = CountingDetector()
    assert detector.loaded is False
    detector.ensure_loaded()
    detector.ensure_loaded()
    assert detector.loaded is True
    assert detector.calls == 1


def test_error_status_metadata_and_pickle_roundtrips():
    for error, status in [(errors.NoFaceFound(), 422), (errors.AnalysisTimeout(), 504),
                          (errors.Cancelled(), 409), (errors.QueueFull(), 503)]:
        assert error.status_code == status
        assert isinstance(error.message, str) and error.message
        restored = pickle.loads(pickle.dumps(error))
        assert restored.status_code == status
        assert restored.message == error.message
        assert restored.headers == error.headers
    too_large = pickle.loads(pickle.dumps(errors.FileTooLarge(12)))
    assert too_large.max_mb == 12
    unsupported = pickle.loads(pickle.dumps(errors.UnsupportedFormat("audio")))
    assert unsupported.kind == "audio"
    explicit = errors.AnalysisError("message", 418, {"X-Test": "1"})
    restored = pickle.loads(pickle.dumps(explicit))
    assert (restored.status_code, restored.headers, str(restored)) == (418, {"X-Test": "1"}, "message")


def test_upload_size_boundary_and_failure_cleanup(monkeypatch, tmp_path):
    monkeypatch.setattr(uploads, "CHUNK", 4)
    monkeypatch.setattr(settings, "max_image_mb", 2)
    monkeypatch.setattr(settings, "tmp_dir", str(tmp_path / "uploads"))
    monkeypatch.setattr(uploads.filetype, "guess", lambda path: SimpleNamespace(mime="image/png"))
    monkeypatch.setattr(uploads, "deep_validate", lambda path, kind: None)
    incoming = upload(b"12345678")
    original_read = incoming.read
    reads = []
    async def bounded_read(size=-1):
        reads.append(size)
        return await original_read(size)
    monkeypatch.setattr(incoming, "read", bounded_read)
    saved = asyncio.run(uploads.save_upload(incoming, "image"))
    assert reads == [4, 4, 4]
    assert Path(saved.path).parent == tmp_path / "uploads"
    assert saved.size == 8
    assert saved.mime == "image/png"
    assert Path(saved.path).read_bytes() == b"12345678"
    for data, error in [(b"123456789", errors.FileTooLarge), (b"", errors.AnalysisError)]:
        before = set((tmp_path / "uploads").iterdir())
        with pytest.raises(error) as raised:
            asyncio.run(uploads.save_upload(upload(data), "image"))
        assert isinstance(raised.value.message, str) and raised.value.message
        assert set((tmp_path / "uploads").iterdir()) == before
    monkeypatch.setattr(uploads.filetype, "guess", lambda path: None)
    with pytest.raises(errors.UnsupportedFormat):
        asyncio.run(uploads.save_upload(upload(b"1234"), "image"))


def test_deep_validation_stream_and_pixel_boundaries(monkeypatch, tmp_path):
    path = tmp_path / "image.png"
    path.write_bytes(png())
    monkeypatch.setattr(settings, "max_image_pixels", 6)
    uploads.deep_validate(str(path), "image")
    monkeypatch.setattr(settings, "max_image_pixels", 5)
    with pytest.raises(errors.AnalysisError) as raised:
        uploads.deep_validate(str(path), "image")
    assert raised.value.status_code == 422
    assert isinstance(raised.value.message, str) and raised.value.message
    path.write_bytes(b"corrupt image")
    with pytest.raises(errors.AnalysisError) as raised:
        uploads.deep_validate(str(path), "image")
    assert raised.value.status_code == 422
    assert isinstance(raised.value.message, str) and raised.value.message
    monkeypatch.setattr(uploads, "probe", lambda path: None)
    with pytest.raises(errors.AnalysisError) as raised:
        uploads.deep_validate("unused", "audio")
    assert raised.value.status_code == 422
    assert isinstance(raised.value.message, str) and raised.value.message
    for kind, duration_setting in [("audio", "max_audio_s"), ("video", "max_video_s")]:
        monkeypatch.setattr(settings, duration_setting, 120)
        monkeypatch.setattr(settings, "max_video_height", 100)
        info = SimpleNamespace(has_audio=True, has_video=True, duration_s=120, height=100)
        monkeypatch.setattr(uploads, "probe", lambda path, info=info: info)
        uploads.deep_validate("unused", kind)
        info.duration_s = None
        uploads.deep_validate("unused", kind)
        info.duration_s = 121
        with pytest.raises(errors.AnalysisError) as raised:
            uploads.deep_validate("unused", kind)
        assert raised.value.status_code == 422
        assert isinstance(raised.value.message, str) and raised.value.message
        info.duration_s = 1
        setattr(info, f"has_{kind}", False)
        with pytest.raises(errors.AnalysisError) as raised:
            uploads.deep_validate("unused", kind)
        assert raised.value.status_code == 422
        assert isinstance(raised.value.message, str) and raised.value.message
        setattr(info, f"has_{kind}", True)
        if kind == "video":
            info.height = 101
            with pytest.raises(errors.AnalysisError) as raised:
                uploads.deep_validate("unused", kind)
            assert raised.value.status_code == 422
            assert isinstance(raised.value.message, str) and raised.value.message


def test_identity_hmac_and_api_key_validation(monkeypatch):
    monkeypatch.setattr(settings, "api_keys", ["valid-key"])
    monkeypatch.setattr(settings, "client_hash_secret", "test-only-secret")

    def digest(value):
        return hmac.new(b"test-only-secret", value.encode(), hashlib.sha256).hexdigest()[:24]

    cases = [({}, "203.0.113.7", False), ({"x-api-key": "valid-key"}, "valid-key", True),
             ({"x-api-key": "invalid"}, "203.0.113.7", False),
             ({"cf-connecting-ip": " 203.0.113.8 ", "true-client-ip": "203.0.113.9"}, "203.0.113.8", False),
             ({"true-client-ip": "203.0.113.9"}, "203.0.113.9", False),
             ({"x-forwarded-for": " 203.0.113.10 , 203.0.113.11"}, "203.0.113.10", False)]
    for headers, value, keyed in cases:
        identity, valid = ratelimit.client_identity(request(headers))
        assert valid is keyed
        assert identity == ("k:" if keyed else "ip:") + digest(value)
    assert ratelimit.client_identity(request(client=None)) == ("ip:" + digest("unknown"), False)


def test_rate_limit_buckets_expiry_and_retry_boundary(monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    monkeypatch.setattr(ratelimit.time, "time", lambda: 61.2)
    monkeypatch.setattr(settings, "api_keys", ["valid-key"])
    for name, value in [("rl_fast_per_min", 2), ("rl_fast_per_min_key", 7),
                        ("rl_video_per_10min", 3), ("rl_video_per_10min_key", 8),
                        ("rl_poll_per_min", 4), ("rl_poll_per_min_key", 9)]:
        monkeypatch.setattr(settings, name, value)
    redis = MagicMock()
    pipe = redis.pipeline.return_value
    monkeypatch.setattr(ratelimit, "get_redis", lambda: redis)
    for bucket, cap, keyed_cap, window_s in [("fast", 2, 7, 60), ("video", 3, 8, 600), ("poll", 4, 9, 60)]:
        for headers, allowed in [({}, cap), ({"x-api-key": "valid-key"}, keyed_cap)]:
            pipe.reset_mock()
            pipe.execute.return_value = [allowed, True]
            req = request(headers)
            ratelimit.check_rate_limit(req, bucket)
            identity, _ = ratelimit.client_identity(req)
            key = f"rl:{bucket}:{identity}:{int(61.2 // window_s)}"
            pipe.incr.assert_called_once_with(key)
            pipe.expire.assert_called_once_with(key, window_s + 5)
            pipe.execute.return_value = [str(allowed + 1), True]
            with pytest.raises(errors.RateLimited) as raised:
                ratelimit.check_rate_limit(req, bucket)
            assert raised.value.status_code == 429
            assert raised.value.headers["Retry-After"] == ("59" if window_s == 60 else "539")
    monkeypatch.setattr(ratelimit.time, "time", lambda: 119.8)
    pipe.execute.return_value = [100, True]
    with pytest.raises(errors.RateLimited) as raised:
        ratelimit.check_rate_limit(request(), "fast")
    assert raised.value.headers["Retry-After"] == "1"
    monkeypatch.setattr(settings, "rate_limit_enabled", False)
    redis.reset_mock()
    ratelimit.check_rate_limit(request(), "fast")
    redis.pipeline.assert_not_called()


def test_duplicate_validation_boundaries_and_partial_failures(monkeypatch):
    raw = png()
    def good(name="ok.png"):
        return upload(raw, name)

    single = good()
    read = MagicMock(wraps=single.file.read)
    monkeypatch.setattr(single.file, "read", read)
    with pytest.raises(errors.AnalysisError):
        duplicates.compare_batch([single])
    read.assert_not_called()
    monkeypatch.setattr(duplicates, "MAX_FILE_BYTES", len(raw))
    monkeypatch.setattr(duplicates, "MAX_TOTAL_BYTES", len(raw) * 2)
    assert duplicates.compare_batch([good(), good("b.png")]).valid_images == 2
    monkeypatch.setattr(duplicates, "MAX_TOTAL_BYTES", len(raw) * 2 - 1)
    with pytest.raises(errors.FileTooLarge) as raised:
        duplicates.compare_batch([good(), good("b.png")])
    assert raised.value.max_mb == 200
    monkeypatch.setattr(duplicates, "MAX_TOTAL_BYTES", 100000)
    broken = UploadFile(file=MagicMock(), filename="broken.png")
    broken.file.read.side_effect = OSError("test read failure")
    result = duplicates.compare_batch([broken, good(), good("b.png")])
    assert result.valid_images == 2 and result.failed_images == 1
    assert result.failed_files[0].filename == "broken.png"
    assert isinstance(result.failed_files[0].error, str)
    result = duplicates.compare_batch([upload(raw + b"x", "oversize.png"), good(), good("b.png")])
    assert result.valid_images == 2 and result.failed_files[0].filename == "oversize.png"
    result = duplicates.compare_batch([upload(b"not an image", "invalid.png"), good(), good("b.png")])
    assert result.valid_images == 2 and result.failed_files[0].filename == "invalid.png"
    monkeypatch.setattr(settings, "max_image_pixels", 6)
    assert duplicates.compare_batch([good(None), good("b.png")]).valid_images == 2
    monkeypatch.setattr(settings, "max_image_pixels", 5)
    with pytest.raises(errors.AnalysisError) as raised:
        duplicates.compare_batch([good(), good("b.png")])
    assert raised.value.status_code == 400
    assert isinstance(raised.value.message, str) and raised.value.message
    # A rejected large image must not prevent later valid images being compared.
    monkeypatch.setattr(settings, "max_image_pixels", 6)
    monkeypatch.setattr(duplicates, "MAX_FILE_BYTES", 10000)
    result = duplicates.compare_batch([upload(png((3, 3)), "pixels.png"), good(), good("b.png")])
    assert result.valid_images == 2 and result.failed_files[0].filename == "pixels.png"
    with pytest.raises(errors.AnalysisError) as raised:
        duplicates.compare_batch([])
    assert raised.value.status_code == 400
    assert isinstance(raised.value.message, str) and raised.value.message
    with pytest.raises(errors.AnalysisError) as raised:
        duplicates.compare_batch([good()] * 21)
    assert isinstance(raised.value.message, str) and raised.value.message
    seen = set()
    assert duplicates.sanitize_filename(" / ", 4, seen) == "image_5.jpg"
    assert duplicates.sanitize_filename(r"C:\private\photo.jpg", 0, seen) == "photo.jpg"
    assert duplicates.sanitize_filename("a.jpg", 0, seen) == "a.jpg"
    assert duplicates.sanitize_filename("a.jpg", 1, seen) == "a_1.jpg"
    assert duplicates.sanitize_filename("a.jpg", 2, seen) == "a_2.jpg"


def test_duplicate_multiple_groups_and_potential_similarity_counts(monkeypatch):
    raw_a, raw_b = png(), png((3, 2))
    hashes = iter([imagehash.hex_to_hash(h) for h in ["0" * 16, "0" * 16, "000000000000003f", "000000000000003f"]])
    monkeypatch.setattr(duplicates.imagehash, "phash", lambda image: next(hashes))
    result = duplicates.compare_batch([upload(raw_a, "a.png"), upload(raw_a, "b.png"),
                                       upload(raw_b, "c.png"), upload(raw_b, "d.png")])
    assert [group.group_id for group in result.exact_duplicate_groups] == ["group-1", "group-2"]
    assert result.summary.exact_duplicate_pairs == 2
    assert result.summary.potentially_similar_pairs == 4
    assert all(match.hamming_distance == 6 for match in result.similar_matches)
