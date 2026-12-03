"""A9 rPPG (experimental): POS/CHROM on synthetic pulses, the judgement, the video gates.

Synthetic only (no faces of real people): skin-coloured regions whose colour pulses at a known
rate, written losslessly (FFV1) so the tiny signal survives. Real-world performance is for the
C1 spike run on FF++ / Celeb-DF; these tests pin the maths and the wording.
"""

from __future__ import annotations

import numpy as np
import pytest

from app.core.config import settings
from app.forensics import rppg
from app.forensics.base import EvidenceContext

cv2 = pytest.importorskip("cv2")

FPS = 30.0
SKIN = np.array([180.0, 130.0, 110.0])
PULSE_DIR = np.array([0.33, 0.77, 0.53])  # blood volume changes green most (Wang et al.)
BOX = (30, 20, 130, 140)


def trace(bpm: float | None, seconds: float = 12.0, amp: float = 0.01, noise: float = 0.15, seed: int = 0):
    """Mean RGB of one skin region over time, with slow lighting drift."""
    rng = np.random.default_rng(seed)
    t = np.arange(int(seconds * FPS)) / FPS
    pulse = np.sin(2 * np.pi * (bpm or 0) / 60 * t) if bpm else 0.0
    drift = 1 + 0.02 * t / seconds
    rgb = SKIN[None, :] * drift[:, None] * (1 + amp * np.outer(pulse if bpm else np.zeros_like(t), PULSE_DIR))
    return rgb + rng.normal(0, noise, rgb.shape)


# ------------------------------------------------------------------ signal processing
def test_bandpass_removes_drift_and_keeps_the_pulse():
    t = np.arange(600) / FPS
    x = 5 + 0.5 * t + np.sin(2 * np.pi * 1.2 * t)
    y = rppg.bandpass(x, FPS)
    assert abs(y.mean()) < 0.05
    bpm, snr = rppg.peak_and_snr(y, FPS)
    assert bpm == pytest.approx(72, abs=1.5) and snr > 10


@pytest.mark.parametrize("method", [rppg.pos, rppg.chrom])
@pytest.mark.parametrize("bpm", [55, 72, 110])
def test_pos_and_chrom_recover_the_pulse(method, bpm):
    got, snr = rppg.peak_and_snr(method(trace(bpm), FPS), FPS)
    assert got == pytest.approx(bpm, abs=2) and snr > settings.rppg_snr_ok_db


def test_noise_alone_has_no_clear_pulse():
    _, snr = rppg.peak_and_snr(rppg.pos(trace(None, noise=0.5), FPS), FPS)
    assert snr < settings.rppg_snr_ok_db


# ------------------------------------------------------------------ judgement
def judge(traces):  # noqa: ANN001, ANN201
    return rppg.RppgExtractor().judge(rppg.assess(traces, FPS))


def test_coherent_pulse_is_weak_evidence_of_a_real_face():
    ev = judge({k: trace(72, seed=i) for i, k in enumerate(rppg.ROIS)})
    assert (ev.kind, ev.strength, ev.direction) == ("rppg", "weak", "real")
    assert "about 72 bpm" in ev.summary and "experimental" in ev.summary
    assert ev.details["experimental"] is True and ev.details["hr_spread_bpm"] <= settings.rppg_agree_bpm


def test_regions_that_disagree_are_weak_evidence_of_manipulation():
    ev = judge({"forehead": trace(66, seed=1), "left_cheek": trace(100, seed=2), "right_cheek": trace(101, seed=3)})
    assert (ev.strength, ev.direction) == ("weak", "fake")
    assert ev.details["hr_spread_bpm"] >= settings.rppg_disagree_bpm


def test_no_signal_is_inconclusive_never_fake():
    ev = judge({k: trace(None, noise=0.5, seed=i) for i, k in enumerate(rppg.ROIS)})
    assert (ev.strength, ev.direction) == ("none", "neutral") and "inconclusive" in ev.summary


def test_never_strong_and_never_a_probability():
    cases = [
        {k: trace(72, seed=i) for i, k in enumerate(rppg.ROIS)},
        {"forehead": trace(60), "left_cheek": trace(120, seed=1), "right_cheek": trace(90, seed=2)},
        {k: trace(None, seed=i) for i, k in enumerate(rppg.ROIS)},
    ]
    for traces in cases:
        ev = judge(traces)
        assert ev.strength in ("weak", "none") and ev.score is None


# ------------------------------------------------------------------ video
def write_video(path, seconds: float, fps: float = FPS, bpm: dict[str, float] | None = None):  # noqa: ANN001
    """160x160 lossless video: grey background, a skin 'face' whose regions pulse at given rates."""
    bpm = bpm if bpm is not None else dict.fromkeys(rppg.ROIS, 72.0)
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"FFV1"), fps, (160, 160))
    assert writer.isOpened()
    x0, y0, x1, y1 = BOX
    w, h = x1 - x0, y1 - y0
    rng = np.random.default_rng(0)
    for i in range(int(seconds * fps)):
        t = i / fps
        frame = np.full((160, 160, 3), 60.0)
        frame[y0:y1, x0:x1] = SKIN
        for name, (a, b, c, d) in rppg.ROIS.items():
            f = bpm.get(name)
            if f:
                frame[y0 + int(b * h) : y0 + int(d * h), x0 + int(a * w) : x0 + int(c * w)] *= (
                    1 + 0.02 * np.sin(2 * np.pi * f / 60 * t) * PULSE_DIR
                )
        frame += rng.normal(0, 1.0, frame.shape)
        writer.write(cv2.cvtColor(np.clip(frame, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR))
    writer.release()
    return str(path)


@pytest.fixture
def face_at_box(monkeypatch):
    from app.preprocessing import faces

    monkeypatch.setattr(faces, "detect_faces", lambda img, **kw: [(BOX, None)])


def _run(path: str):  # noqa: ANN202
    (ev,) = rppg.RppgExtractor().run(EvidenceContext(path=path, media_type="video")).evidence
    return ev


def test_video_with_a_pulse(tmp_path, face_at_box):
    ev = _run(write_video(tmp_path / "real.avi", 12))
    assert (ev.strength, ev.direction) == ("weak", "real")
    assert all(v == pytest.approx(72, abs=3) for v in ev.details["pulse_bpm"].values())
    assert ev.details["fps"] == 30.0 and ev.details["frames"] == 360


def test_video_whose_cheeks_disagree(tmp_path, face_at_box):
    path = write_video(tmp_path / "swap.avi", 12, bpm={"forehead": 66.0, "left_cheek": 100.0, "right_cheek": 100.0})
    assert (_run(path).direction, _run(path).strength) == ("fake", "weak")


@pytest.mark.parametrize(
    ("seconds", "fps", "reason"),
    [(6, 30.0, "at least 10 seconds"), (12, 10.0, "at least 15 frames per second")],
)
def test_videos_that_dont_qualify_are_skipped_with_the_reason(tmp_path, face_at_box, seconds, fps, reason):
    ev = _run(write_video(tmp_path / "v.avi", seconds, fps))
    assert (ev.strength, ev.direction) == ("none", "neutral")
    assert ev.summary.startswith("Pulse check skipped (experimental)") and reason in ev.summary


def test_no_face_or_a_moving_face_is_skipped(tmp_path, monkeypatch):
    from app.preprocessing import faces

    path = write_video(tmp_path / "v.avi", 11)
    monkeypatch.setattr(faces, "detect_faces", lambda img, **kw: [])
    assert "one face visible" in _run(path).summary
    boxes = iter([(BOX[0] + 40 * (i % 2), *BOX[1:]) for i in range(100)])
    monkeypatch.setattr(faces, "detect_faces", lambda img, **kw: [(next(boxes), None)])
    assert "steady face" in _run(path).summary


def test_runs_through_the_registry_last_and_never_fails_the_analysis(tmp_path, face_at_box, monkeypatch):
    from app.forensics import registry

    monkeypatch.setattr(settings, "forensics_enabled", ["rppg"])
    registry.reset()
    try:
        bundle = registry.run_extractors(EvidenceContext(path=str(tmp_path / "missing.avi"), media_type="video"))
        (ev,) = bundle.evidence
        assert "could not be read" in ev.summary  # a broken file is a skip, not an error
    finally:
        registry.reset()
    from app.core.config import Settings

    assert Settings().forensics_enabled[-1] == "rppg"  # costliest last: the time budget cuts it first
