"""Regression tests for bugs fixed while building the features.

* Portrait 4K: the upload check compared only the height with 2160, so a phone's portrait
  4K video (2160 x 3840) was refused as "above 4K" while the same video in landscape passed.
* Extractors used ``assert ctx.image is not None``; under ``python -O`` asserts vanish, so a
  missing image would crash inside numpy instead of being skipped.
"""

from __future__ import annotations

import shutil
import subprocess

import pytest

from app.core.config import settings
from app.core.uploads import _too_large
from app.forensics.base import EvidenceContext


@pytest.mark.parametrize(
    ("size", "too_large"),
    [
        ((3840, 2160), False),  # landscape 4K
        ((2160, 3840), False),  # portrait 4K: the bug
        ((1080, 1920), False),
        ((4096, 2160), True),  # DCI 4K is wider than the limit
        ((2160, 4096), True),
        ((3000, 3000), True),  # short side above 2160
        ((7680, 4320), True),  # 8K
        ((None, None), False),  # unknown: other checks decide
        ((None, 4000), True),  # one side known: held to the long-side limit
    ],
)
def test_4k_in_either_orientation(size, too_large):
    assert _too_large(*size) is too_large


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg not installed")
@pytest.mark.parametrize(("w", "h", "status"), [(240, 120, 202), (120, 240, 202), (320, 320, 422)])
def test_portrait_video_is_accepted_end_to_end(client, monkeypatch, tmp_path, w, h, status):
    # Scaled-down limits (short side 200, long side 300) keep the fixture videos tiny.
    monkeypatch.setattr(settings, "max_video_height", 200)
    monkeypatch.setattr(settings, "max_video_long_side", 300)
    out = tmp_path / f"{w}x{h}.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"testsrc=duration=1:size={w}x{h}:rate=10",
         "-c:v", "libx264", "-pix_fmt", "yuv420p", str(out)],
        check=True,
    )  # fmt: skip
    r = client.post("/api/v1/analyze/video", files={"file": ("v.mp4", out.read_bytes(), "video/mp4")})
    assert r.status_code == status, r.text
    if status == 422:
        assert r.json()["error"] == "Video resolution above 4K is not supported."


@pytest.mark.parametrize("name", ["ela", "noise_residual", "spectrum", "watermark_image"])
def test_image_extractors_skip_without_an_image(name):
    """Called directly with no decoded image, an extractor returns nothing instead of crashing."""
    from app.forensics.registry import _catalogue

    out = _catalogue()[name]().run(EvidenceContext(path="unused", media_type="image", image=None))
    assert out.evidence == [] and out.layers == []


# ======================================================== round 4 regressions
def _ffmpeg_audio(tmp_path, name: str, codec: list[str], seconds: float = 2.0) -> str:
    out = tmp_path / name
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"sine=frequency=300:duration={seconds}",
         *codec, str(out)],
        check=True,
    )  # fmt: skip
    return str(out)


needs_ffmpeg = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg not installed")


@needs_ffmpeg
@pytest.mark.parametrize(
    ("name", "codec"),
    [("voice.m4a", ["-c:a", "aac"]), ("voice.mp3", []), ("voice.ogg", ["-c:a", "libopus"]), ("voice.wav", [])],
)
def test_every_advertised_audio_format_decodes(tmp_path, name, codec):
    """Bug: libsndfile can't read AAC, so every .m4a (listed on the upload form) failed with 422."""
    import glob

    from app.preprocessing.media import load_audio_16k

    path = _ffmpeg_audio(tmp_path, name, codec)
    wav = load_audio_16k(path)
    assert wav.dtype.name == "float32" and abs(len(wav) - 32_000) < 2_000  # ~2 s at 16 kHz mono
    assert glob.glob(path + ".decoded*") == []  # the temporary WAV never outlives the call


@needs_ffmpeg
def test_undecodable_audio_raises_cleanly(tmp_path):
    from app.preprocessing.media import load_audio_16k

    junk = tmp_path / "junk.m4a"
    junk.write_bytes(b"\x00" * 600)
    with pytest.raises(ValueError, match="could not decode"):
        load_audio_16k(str(junk))
    assert not (tmp_path / "junk.m4a.decoded.wav").exists()


@needs_ffmpeg
def test_real_audio_detector_scores_m4a(tmp_path):
    """The real HFAudioDetector code path (model replaced by a fixed scorer: no weights needed)."""
    from app.detectors.audio import HFAudioDetector

    det = HFAudioDetector("MelodyMachine/Deepfake-audio-detection-V2", window_s=4.0)
    calls = []

    def fake_pipe(inputs, top_k):
        calls.append(len(inputs["raw"]))
        return [{"label": "fake", "score": 0.7}, {"label": "real", "score": 0.3}]

    det.pipe, det._loaded = fake_pipe, True
    r = det.predict(_ffmpeg_audio(tmp_path, "memo.m4a", ["-c:a", "aac"], seconds=5.0))
    assert r.fake_probability == pytest.approx(0.7) and r.extra["duration_s"] == pytest.approx(5.0, abs=0.1)
    assert len(calls) == 2  # 4 s window + 1 s tail


def test_api_keys_are_compared_in_constant_time(monkeypatch):
    """Bug: ``key in settings.api_keys`` uses ==, which leaks via timing how much of a key matched."""
    import hmac
    import inspect

    from app.core import ratelimit

    monkeypatch.setattr(settings, "api_keys", ["alpha-key-000", "bravo-key-111"])
    assert ratelimit.valid_api_key("bravo-key-111") is True
    for bad in ("bravo-key-11", "bravo-key-1110", "BRAVO-key-111", "", None):
        assert ratelimit.valid_api_key(bad) is False
    monkeypatch.setattr(settings, "api_keys", [])
    assert ratelimit.valid_api_key("anything") is False
    src = inspect.getsource(ratelimit.valid_api_key)
    assert "compare_digest" in src and hmac.compare_digest  # the comparison primitive in use


def test_unstarted_event_stream_does_not_leak_a_slot():
    """Bug: the route reserved a slot before streaming; a client that left before the first
    byte meant the generator never ran its finally, and the slot leaked until restart."""
    import asyncio
    import gc

    from app.schemas import JobStatus
    from app.services import events

    done = JobStatus(job_id="j", status="done", progress=1.0)
    gen = events.stream("j", done)
    del gen
    gc.collect()
    assert events.open_streams() == 0

    async def consume() -> list[str]:
        return [frame async for frame in events.stream("j", done)]

    frames = asyncio.run(consume())
    assert any(f.startswith("event: done") for f in frames) and events.open_streams() == 0


def test_jpeg_with_corrupt_image_data_is_422_not_500(client):
    """Bug: Image.verify() (API) checks structure only; corrupt entropy-coded data passed upload
    validation and the worker's full decode raised OSError -> 500 "Internal error"."""
    import io

    import numpy as np
    from PIL import Image

    buf = io.BytesIO()
    Image.fromarray(np.random.default_rng(0).integers(0, 255, (64, 64, 3), dtype=np.uint8)).save(buf, "JPEG")
    data = bytearray(buf.getvalue())
    sos = data.index(b"\xff\xda")  # start of scan: everything after is compressed pixel data
    for i in range(sos + 40, len(data) - 2, 7):
        data[i] = 0xFF  # 0xFF bytes inside scan data are invalid markers: "broken data stream"
    r = client.post("/api/v1/analyze/image", files={"file": ("broken.jpg", bytes(data), "image/jpeg")})
    assert r.status_code == 422, r.text
    assert r.json() == {"error": "Could not decode the image."}


# ======================================================== round 5 regressions
@needs_ffmpeg
def test_very_short_m4a_says_too_short_not_undecodable(tmp_path):
    """Bug: the ffmpeg fallback reused the video rule "WAV <= 1000 bytes = no soundtrack", so a
    0.02 s M4A failed as "Could not decode the audio" instead of the real reason."""
    from app.detectors.audio import HFAudioDetector
    from app.preprocessing.media import load_audio_16k

    path = _ffmpeg_audio(tmp_path, "blip.m4a", ["-c:a", "aac"], seconds=0.02)
    assert len(load_audio_16k(path)) < 8_000  # decodes (a few hundred samples)
    det = HFAudioDetector("MelodyMachine/Deepfake-audio-detection-V2")
    det._loaded = True
    with pytest.raises(Exception, match="shorter than 0.5 seconds"):
        det.predict(path)
