"""A9. Physiological signal (rPPG), **experimental** (docs/features/01-detection.md).

Blood flow makes skin colour change very slightly with each heartbeat. Remote
photoplethysmography recovers that pulse from video: here with the classical POS (Wang et al.,
2017) and CHROM (de Haan & Jeanne, 2013) methods, re-implemented in NumPy (~300 lines) rather
than taking pyVHR, which is GPL-3.0 (design doc: decide consciously; this keeps the backend's
licence unchanged).

What is measured, on three skin regions of a steady face (forehead, left cheek, right cheek):
* the pulse rate each region shows (spectral peak in 0.7-4 Hz, i.e. 42-240 bpm);
* its signal-to-noise ratio (de Haan's SNR: power at the peak and its harmonic vs the rest);
* whether the regions agree, and whether POS and CHROM agree.

How findings are worded (never ``strong``, never a probability, display-only):
* regions agree on one clear pulse -> weak evidence of a real face;
* regions each show a clear pulse but **disagree** -> weak evidence of manipulation (a swapped
  face can carry inconsistent signals);
* no clear pulse anywhere -> **inconclusive**: compression destroys this signal, so absence is
  not evidence of anything.

Requirements (else the check is skipped and says why): at least ``MML_RPPG_MIN_SECONDS`` (10)
of contiguous video at ``MML_RPPG_MIN_FPS`` (15) or more, with one steady face. Thresholds sit
between the synthetic cases in ``tests/test_rppg.py``; the C1 run (``python -m bench --target
rppg``) on FF++ / Celeb-DF decides keep or drop. Output: numbers only, never frames or crops.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import numpy as np

from app.core.config import settings
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput

BAND_HZ = (0.7, 4.0)
# Skin regions as fractions of the face box (x0, y0, x1, y1): forehead and both cheeks.
ROIS: dict[str, tuple[float, float, float, float]] = {
    "forehead": (0.30, 0.08, 0.70, 0.25),
    "left_cheek": (0.15, 0.45, 0.38, 0.70),
    "right_cheek": (0.62, 0.45, 0.85, 0.70),
}


# ------------------------------------------------------------------ signal processing
def bandpass(x: np.ndarray, fps: float, band: tuple[float, float] = BAND_HZ) -> np.ndarray:
    """Zero-phase FFT band-pass after removing the mean and linear trend (slow lighting drift)."""
    x = np.asarray(x, dtype=np.float64)
    t = np.arange(x.size)
    x = x - np.polyval(np.polyfit(t, x, 1), t) if x.size > 2 else x - x.mean()
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(x.size, 1.0 / fps)
    spec[(freqs < band[0]) | (freqs > band[1])] = 0
    return np.fft.irfft(spec, n=x.size)


def pos(rgb: np.ndarray, fps: float, window_s: float = 1.6) -> np.ndarray:
    """Plane-Orthogonal-to-Skin (Wang et al. 2017): overlap-added projections of normalised RGB."""
    rgb = np.asarray(rgb, dtype=np.float64)
    n, w = rgb.shape[0], max(2, int(round(window_s * fps)))
    out = np.zeros(n)
    projection = np.array([[0.0, 1.0, -1.0], [-2.0, 1.0, 1.0]])
    for start in range(0, max(1, n - w + 1)):
        block = rgb[start : start + w]
        mean = block.mean(axis=0)
        if np.any(mean <= 0):
            continue
        s = (block / mean) @ projection.T  # (w, 2)
        s1, s2 = s[:, 0], s[:, 1]
        alpha = s1.std() / s2.std() if s2.std() > 1e-12 else 0.0
        h = s1 + alpha * s2
        out[start : start + w] += h - h.mean()
    return bandpass(out, fps)


def chrom(rgb: np.ndarray, fps: float) -> np.ndarray:
    """CHROM (de Haan & Jeanne 2013): chrominance signals with a skin-tone standardisation."""
    rgb = np.asarray(rgb, dtype=np.float64)
    norm = rgb / np.maximum(rgb.mean(axis=0), 1e-9)
    xs = 3 * norm[:, 0] - 2 * norm[:, 1]
    ys = 1.5 * norm[:, 0] + norm[:, 1] - 1.5 * norm[:, 2]
    xf, yf = bandpass(xs, fps), bandpass(ys, fps)
    alpha = xf.std() / yf.std() if yf.std() > 1e-12 else 0.0
    return xf - alpha * yf


def peak_and_snr(signal: np.ndarray, fps: float) -> tuple[float, float]:
    """(pulse in bpm, SNR in dB): power within 0.1 Hz of the peak and 0.2 Hz of its harmonic vs the rest."""
    x = np.asarray(signal, dtype=np.float64)
    n = max(x.size, int(fps * 60))  # zero-pad to 1/60 Hz bins: bpm resolution of 1
    power = np.abs(np.fft.rfft(x - x.mean(), n=n)) ** 2
    freqs = np.fft.rfftfreq(n, 1.0 / fps)
    band = (freqs >= BAND_HZ[0]) & (freqs <= BAND_HZ[1])
    if not band.any() or power[band].sum() <= 0:
        return float("nan"), float("-inf")
    f0 = float(freqs[band][int(np.argmax(power[band]))])
    signal_mask = (np.abs(freqs - f0) <= 0.1) | (np.abs(freqs - 2 * f0) <= 0.2)
    sig = float(power[band & signal_mask].sum())
    noise = float(power[band & ~signal_mask].sum())
    snr = 10 * np.log10(sig / noise) if noise > 0 else float("inf")
    return f0 * 60.0, float(snr)


@dataclass
class Assessment:
    hr_bpm: dict[str, float]
    snr_db: dict[str, float]
    pos_chrom_gap_bpm: float
    spread_bpm: float
    clear_regions: int
    frames: int
    fps: float
    extra: dict[str, Any] = field(default_factory=dict)

    @property
    def median_hr(self) -> float:
        return float(np.median(list(self.hr_bpm.values())))


def assess(traces: dict[str, np.ndarray], fps: float) -> Assessment:
    """POS per region, plus a CHROM cross-check on the pooled skin signal."""
    hr, snr = {}, {}
    for name, rgb in traces.items():
        hr[name], snr[name] = peak_and_snr(pos(rgb, fps), fps)
    pooled = np.mean([traces[k] for k in traces], axis=0)
    hr_pos, _ = peak_and_snr(pos(pooled, fps), fps)
    hr_chrom, _ = peak_and_snr(chrom(pooled, fps), fps)
    clear = {k: v for k, v in hr.items() if snr[k] >= settings.rppg_snr_ok_db}
    spread = float(max(clear.values()) - min(clear.values())) if len(clear) >= 2 else float("nan")
    return Assessment(
        hr_bpm=hr,
        snr_db=snr,
        pos_chrom_gap_bpm=float(abs(hr_pos - hr_chrom)),
        spread_bpm=spread,
        clear_regions=len(clear),
        frames=int(next(iter(traces.values())).shape[0]),
        fps=fps,
    )


# ------------------------------------------------------------------ reading the video
class Skip(Exception):
    """The video doesn't meet the requirements; the message says which, in plain words."""


def _roi_means(frame_rgb: np.ndarray, box: tuple[int, int, int, int]) -> dict[str, np.ndarray]:
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    out = {}
    for name, (a, b, c, d) in ROIS.items():
        patch = frame_rgb[y0 + int(b * h) : y0 + int(d * h), x0 + int(a * w) : x0 + int(c * w)]
        out[name] = patch.reshape(-1, 3).mean(axis=0) if patch.size else np.zeros(3)
    return out


def read_traces(path: str, detect: Any = None) -> tuple[dict[str, np.ndarray], float]:
    """Mean skin colour per region per frame, over a contiguous window from the middle of the video."""
    import cv2  # noqa: PLC0415

    if detect is None:
        from PIL import Image  # noqa: PLC0415

        from app.preprocessing.faces import detect_faces  # noqa: PLC0415

        def detect(rgb: np.ndarray) -> tuple[int, int, int, int] | None:
            found = detect_faces(Image.fromarray(rgb), margin=0.0, max_faces=1)
            return found[0][0] if found else None

    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        raise Skip("the video could not be read")
    try:
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        if fps < settings.rppg_min_fps:
            raise Skip(f"it needs at least {settings.rppg_min_fps:g} frames per second")
        if total / fps < settings.rppg_min_seconds:
            raise Skip(f"it needs at least {settings.rppg_min_seconds:g} seconds of video")
        n = int(min(settings.rppg_window_s, total / fps) * fps)
        cap.set(cv2.CAP_PROP_POS_FRAMES, max(0, (total - n) // 2))
        frames: list[np.ndarray] = []
        boxes: list[tuple[int, int, int, int]] = []
        detections = 0
        for i in range(n):
            ok, bgr = cap.read()
            if not ok:
                break
            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            frames.append(rgb)
            if i % settings.rppg_detect_every == 0:
                detections += 1
                box = detect(rgb)
                if box is not None:
                    boxes.append(box)
    finally:
        cap.release()
    if len(frames) < settings.rppg_min_seconds * settings.rppg_min_fps:
        raise Skip(f"it needs at least {settings.rppg_min_seconds:g} seconds of readable video")
    if not boxes or len(boxes) < 0.8 * detections:
        raise Skip("it needs one face visible throughout")
    arr = np.array(boxes, dtype=np.float64)
    sizes = arr[:, 2] - arr[:, 0]
    centres = (arr[:, :2] + arr[:, 2:]) / 2
    if float(np.max(centres.std(axis=0))) > 0.1 * float(np.median(sizes)):
        raise Skip("it needs a steady face (the face moves too much)")
    box = tuple(int(v) for v in np.median(arr, axis=0))
    per_region: dict[str, list[np.ndarray]] = {k: [] for k in ROIS}
    for rgb in frames:
        for k, v in _roi_means(rgb, box).items():  # type: ignore[arg-type]
            per_region[k].append(v)
    return {k: np.array(v) for k, v in per_region.items()}, fps


# ------------------------------------------------------------------ extractor
class RppgExtractor(EvidenceExtractor):
    name = "rppg"
    kind = "rppg"
    media_types = ("video",)
    requires = ("cv2",)

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        try:
            traces, fps = read_traces(ctx.path)
        except Skip as why:
            return ExtractorOutput(
                evidence=[
                    self.evidence(
                        f"Pulse check skipped (experimental): {why}.", "none", "neutral", details={"skipped": str(why)}
                    )
                ]
            )
        return ExtractorOutput(evidence=[self.judge(assess(traces, fps))])

    def judge(self, a: Assessment) -> Any:
        details = {
            "experimental": True,
            "method": "POS (CHROM cross-check)",
            "pulse_bpm": {k: round(v, 1) for k, v in a.hr_bpm.items()},
            "snr_db": {k: round(v, 1) for k, v in a.snr_db.items()},
            "regions_clear": a.clear_regions,
            "pos_chrom_gap_bpm": round(a.pos_chrom_gap_bpm, 1),
            "frames": a.frames,
            "fps": round(a.fps, 1),
        }
        if a.clear_regions >= 2 and np.isfinite(a.spread_bpm):
            details["hr_spread_bpm"] = round(a.spread_bpm, 1)
            if a.spread_bpm >= settings.rppg_disagree_bpm:
                return self.evidence(
                    "Skin regions of the face show different pulse rates (experimental; a weak sign of manipulation).",
                    "weak",
                    "fake",
                    details=details,
                )
            if a.spread_bpm <= settings.rppg_agree_bpm and a.pos_chrom_gap_bpm <= settings.rppg_agree_bpm:
                return self.evidence(
                    f"A steady pulse-like signal (about {a.median_hr:.0f} bpm) is visible in the face "
                    "(experimental; a weak sign of a real face).",
                    "weak",
                    "real",
                    details=details,
                )
        return self.evidence(
            "No clear pulse signal: inconclusive (experimental; compression often removes it).",
            "none",
            "neutral",
            details=details,
        )
