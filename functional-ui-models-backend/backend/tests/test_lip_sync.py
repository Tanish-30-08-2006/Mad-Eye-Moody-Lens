"""A8 lip sync (SyncNet): parity with upstream's published demo, judgements, gates, pins.

With the real weights and upstream's ``example.avi`` present (``data/weights``), the port must
reproduce upstream's README result (AV offset 3, min dist 5.353, confidence 10.021). In CI a
randomly initialised SyncNet exercises the same code paths; its numbers mean nothing.
"""

from __future__ import annotations

import hashlib
import pathlib
import shutil
import subprocess

import numpy as np
import pytest

torch = pytest.importorskip("torch")
cv2 = pytest.importorskip("cv2")
pytest.importorskip("python_speech_features")

from app.core.config import settings  # noqa: E402
from app.forensics import lip_sync  # noqa: E402
from app.forensics.base import EvidenceContext  # noqa: E402
from tests.media_fixtures import ffmpeg_mp4  # noqa: E402

DATA = pathlib.Path(__file__).resolve().parents[2] / "data" / "weights"
EXAMPLE = DATA / "syncnet-example" / "example.avi"
needs_real = pytest.mark.skipif(
    not ((DATA / "syncnet" / "syncnet_v2.model").exists() and EXAMPLE.exists()),
    reason="real SyncNet weights / upstream example.avi not downloaded",
)
needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")


@pytest.fixture(autouse=True)
def fresh_model():
    lip_sync.reset_model()
    yield
    lip_sync.reset_model()


@pytest.fixture
def random_weights(tmp_path, monkeypatch):
    from app.detectors.syncnet_net import S

    torch.manual_seed(0)
    (tmp_path / "syncnet").mkdir()
    path = tmp_path / "syncnet" / "syncnet_v2.model"
    torch.save(S(num_layers_in_fc_layers=1024).state_dict(), path)
    monkeypatch.setattr(settings, "weights_dir", str(tmp_path))
    monkeypatch.setattr(settings, "syncnet_sha256", hashlib.sha256(path.read_bytes()).hexdigest())
    monkeypatch.setattr(settings, "syncnet_enabled", True)
    return path


def _example() -> tuple[np.ndarray, np.ndarray]:
    import soundfile as sf

    cap = cv2.VideoCapture(str(EXAMPLE))
    frames = []
    while True:
        ok, f = cap.read()
        if not ok:
            break
        frames.append(f)
    wav = EXAMPLE.with_suffix(".test.wav")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(EXAMPLE), "-ac", "1", "-vn",
                    "-acodec", "pcm_s16le", "-ar", "16000", str(wav)], check=True)  # fmt: skip
    audio, _ = sf.read(str(wav), dtype="int16")
    wav.unlink()
    return np.stack(frames), audio


# ------------------------------------------------------------------ parity with upstream (real weights)
@needs_real
def test_reproduces_upstreams_published_demo_result(monkeypatch):
    monkeypatch.setattr(settings, "weights_dir", str(DATA))
    frames, audio = _example()
    r = lip_sync.sync_offset(frames, audio)
    assert r.offset == 3  # upstream README: "AV offset: 3"
    assert r.min_dist == pytest.approx(5.353, abs=0.05)  # "Min dist: 5.353"
    assert r.confidence == pytest.approx(10.021, abs=0.3)  # "Confidence: 10.021"


@needs_real
def test_real_controls_shifted_and_mismatched_audio(monkeypatch):
    monkeypatch.setattr(settings, "weights_dir", str(DATA))
    frames, audio = _example()
    shift = 8000  # 0.5 s = 12.5 frames later
    delayed = lip_sync.sync_offset(frames, np.concatenate([np.zeros(shift, np.int16), audio[:-shift]]))
    assert delayed.offset in (-10, -9) and delayed.confidence > settings.lip_sync_conf_ok
    ev = lip_sync.LipSyncExtractor().judge(delayed)
    assert (ev.strength, ev.direction) == ("weak", "fake") and "out of sync" in ev.summary
    reversed_ = lip_sync.sync_offset(frames, audio[::-1].copy())
    assert reversed_.confidence < settings.lip_sync_conf_ok


@needs_real
def test_full_extractor_on_the_demo_clip(monkeypatch):
    monkeypatch.setattr(settings, "weights_dir", str(DATA))
    monkeypatch.setattr(settings, "syncnet_enabled", True)
    (ev,) = lip_sync.LipSyncExtractor().run(EvidenceContext(path=str(EXAMPLE), media_type="video")).evidence
    assert (ev.kind, ev.strength, ev.direction) == ("lip_sync", "weak", "real")
    assert ev.details["offset_frames"] == 3 and ev.details["windows"] > 60


# ------------------------------------------------------------------ CI paths (random weights)
def test_mfcc_matches_upstreams_shape():
    audio = (np.random.default_rng(0).normal(0, 3000, 16_000)).astype(np.int16)
    m = lip_sync.mfcc(audio)
    assert m.shape[:3] == (1, 1, 13) and abs(m.shape[3] - 100) <= 1  # 100 frames per second


def test_sync_offset_runs_and_rejects_too_short(random_weights):
    rng = np.random.default_rng(1)
    frames = rng.integers(0, 255, (60, 224, 224, 3), dtype=np.uint8)
    audio = rng.normal(0, 3000, int(60 / 25 * 16_000)).astype(np.int16)
    r = lip_sync.sync_offset(frames, audio)
    assert -lip_sync.VSHIFT <= r.offset <= lip_sync.VSHIFT and r.windows == 55
    with pytest.raises(lip_sync.Skip, match="too short"):
        lip_sync.sync_offset(frames[:30], audio)


def test_weights_are_pinned(random_weights, monkeypatch):
    monkeypatch.setattr(settings, "syncnet_sha256", "0" * 64)
    with pytest.raises(RuntimeError, match="SHA-256"):
        lip_sync.load_model()
    lip_sync.reset_model()
    monkeypatch.setattr(settings, "weights_dir", "/nonexistent")
    with pytest.raises(RuntimeError, match="download_models --syncnet"):
        lip_sync.load_model()


@pytest.mark.parametrize(
    ("offset", "conf", "strength", "direction"),
    [(0, 6.0, "weak", "real"), (6, 6.0, "weak", "real"), (-7, 6.0, "weak", "fake"), (12, 9.0, "weak", "fake"),
     (0, 2.9, "none", "neutral"), (14, 0.5, "none", "neutral")],
)  # fmt: skip
def test_judgements_are_never_strong(offset, conf, strength, direction):
    ev = lip_sync.LipSyncExtractor().judge(lip_sync.SyncResult(offset, conf, 5.0, 90))
    assert (ev.strength, ev.direction) == (strength, direction) and ev.score is None
    assert ev.details["offset_ms"] == offset * 40


def test_face_crop_follows_upstream_geometry():
    frame = np.zeros((400, 400, 3), np.uint8)
    frame[220:, :, :] = 255  # below the face box (which ends at row 200) is white
    crop = lip_sync.face_crop(frame, (150, 100, 250, 200))  # a 100 px face box centred at (200, 150)
    # upstream: rows my - bs .. my + 1.8 bs = 100..240, so the crop reaches 40 px below the box (the chin)
    assert crop.shape == (224, 224, 3)
    assert crop[-1].mean() > 200 and crop[0].mean() < 50


@needs_ffmpeg
def test_gates_explain_why_a_video_is_skipped(random_weights, tmp_path, monkeypatch):
    from app.preprocessing import faces

    def run(path: str) -> str:
        (ev,) = lip_sync.LipSyncExtractor().run(EvidenceContext(path=path, media_type="video")).evidence
        assert (ev.strength, ev.direction) == ("none", "neutral")
        return ev.summary

    assert "at least 3 seconds" in run(ffmpeg_mp4(str(tmp_path / "short.mp4"), seconds=1.0))
    silent = ffmpeg_mp4(str(tmp_path / "silent.mp4"), seconds=4.0)
    monkeypatch.setattr(faces, "detect_faces", lambda img, **kw: [])
    assert "one face visible" in run(silent)
    monkeypatch.setattr(faces, "detect_faces", lambda img, **kw: [((40, 20, 120, 100), None)])
    assert "no soundtrack" in run(silent)


def test_off_unless_enabled(monkeypatch):
    monkeypatch.setattr(settings, "syncnet_enabled", False)
    assert not lip_sync.LipSyncExtractor().applies(EvidenceContext(path="v.mp4", media_type="video"))
    monkeypatch.setattr(settings, "syncnet_enabled", True)
    ex = lip_sync.LipSyncExtractor()
    assert ex.applies(EvidenceContext(path="v.mp4", media_type="video"))
    assert not ex.applies(EvidenceContext(path="a.wav", media_type="audio"))
