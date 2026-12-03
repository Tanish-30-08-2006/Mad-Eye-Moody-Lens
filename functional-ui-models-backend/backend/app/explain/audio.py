"""B2. Audio explanations: time-frequency occlusion saliency (docs/features/02-explainability.md).

For the most suspicious 4 s window, hide one time-frequency patch at a time (zero it in
the STFT, inverse-transform, re-score) and measure how much P(synthetic) falls. Patches
whose removal lowers the score most are where the model "heard" the fake. The result is a
coarse grid of numbers (bands x seconds), never audio; the browser draws it over the
user's own spectrogram, like Grad-CAM over a face.

Budget (measured on the real wav2vec2 model, CPU): ~130 ms per masked 4 s window at
batch 8. A 64-band grid would take minutes, so: one window, 6 bands x 4 one-second slots
= 24 masked copies (~3 s), and ``MML_AUDIO_SALIENCY_BUDGET_S`` stops early if exceeded.

Drops are measured in **log-odds** of "synthetic", not probability: near P = 1.0 the
softmax saturates, every masked copy still scores ~1.0, and probability drops are noise
of ~1e-4. Normalised per map, that noise looked like a confident heatmap (found on the
real model). Log-odds don't saturate; and when even they barely move, the map is blanked
and the hint says "nothing in particular drives the score".

Plain-language hints come from fixed rules over where the saliency mass sits (no LLM),
e.g. "most of the evidence is above 4 kHz, where voice generators often leave artefacts".
"""

from __future__ import annotations

import math
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from typing import Any

SR = 16_000
N_FFT, HOP = 512, 128
# Band edges (Hz): pitch + hum | first formants | voice core | upper voice | sibilance | vocoder region.
BANDS_HZ: tuple[float, ...] = (0.0, 300.0, 1000.0, 2000.0, 4000.0, 6000.0, 8000.0)
TIME_SLOTS = 4
BATCH = 8
DIFFUSE_BELOW = 0.2  # log-odds; largest drop under this: nothing in particular drives the score


class BudgetExceeded(Exception):
    pass


@dataclass
class AudioSaliency:
    start: float  # seconds, absolute in the file
    end: float
    fake_probability: float  # P(synthetic) of the unmasked window
    bands_hz: list[float]  # rows + 1 edges, low -> high
    time_edges: list[float]  # cols + 1 edges, absolute seconds
    values: list[float]  # rows x cols, row-major, normalised drops in [0, 1] (all 0 when diffuse)
    drops: list[float]  # same layout, raw drops in log-odds of "synthetic" (can be negative)
    hints: list[dict[str, str]] = field(default_factory=list)  # {"id", "text"} templates

    @property
    def rows(self) -> int:
        return len(self.bands_hz) - 1

    @property
    def cols(self) -> int:
        return len(self.time_edges) - 1

    @property
    def max_drop(self) -> float:
        return max(self.drops) if self.drops else 0.0


def _masked_copies(wav: Any, slots: int, bands: Sequence[float]) -> list[Any]:
    """One waveform per (band, slot) with that time-frequency patch zeroed; row-major (band, slot)."""
    import numpy as np  # noqa: PLC0415
    import torch  # noqa: PLC0415

    x = torch.as_tensor(np.asarray(wav, dtype=np.float32))
    window = torch.hann_window(N_FFT)
    spec = torch.stft(x, N_FFT, HOP, window=window, return_complex=True)  # [F, T]
    freqs = torch.fft.rfftfreq(N_FFT, 1 / SR)
    frame_t = torch.arange(spec.shape[1]) * HOP / SR
    duration = len(wav) / SR
    out = []
    for b in range(len(bands) - 1):
        fmask = (freqs >= bands[b]) & (freqs < bands[b + 1] if b < len(bands) - 2 else freqs <= bands[b + 1])
        for s in range(slots):
            t0, t1 = s * duration / slots, (s + 1) * duration / slots
            tmask = (frame_t >= t0) & (frame_t < t1)
            masked = spec.clone()
            masked[fmask[:, None] & tmask[None, :]] = 0
            out.append(torch.istft(masked, N_FFT, HOP, window=window, length=len(wav)).numpy())
    return out


def occlusion(
    score: Callable[[list[Any]], Sequence[float]],
    wav: Any,
    start: float,
    slots: int = TIME_SLOTS,
    bands: Sequence[float] = BANDS_HZ,
    budget_s: float | None = None,
) -> AudioSaliency:
    """Saliency grid for one window. ``score`` maps waveforms to log-odds of "synthetic" each."""
    t_start = time.perf_counter()
    lo0 = float(score([wav])[0])
    copies = _masked_copies(wav, slots, bands)
    scores: list[float] = []
    for i in range(0, len(copies), BATCH):
        if budget_s is not None and time.perf_counter() - t_start > budget_s:
            raise BudgetExceeded()
        scores.extend(float(v) for v in score(copies[i : i + BATCH]))
    drops = [lo0 - s for s in scores]
    top = max(max(drops), 0.0)
    # Below the diffuse threshold the "map" is noise: blank it rather than stretch it to [0, 1].
    values = [round(max(d, 0.0) / top, 4) if top >= DIFFUSE_BELOW else 0.0 for d in drops]
    duration = len(wav) / SR
    sal = AudioSaliency(
        start=round(start, 3),
        end=round(start + duration, 3),
        fake_probability=round(1 / (1 + math.exp(-max(min(lo0, 50.0), -50.0))), 4),
        bands_hz=[float(b) for b in bands],
        time_edges=[round(start + s * duration / slots, 3) for s in range(slots + 1)],
        values=values,
        drops=[round(d, 4) for d in drops],
    )
    sal.hints = hints(sal)
    return sal


def hints(sal: AudioSaliency) -> list[dict[str, str]]:
    """Template hints (ids are i18n keys, F4). Shown in the summary; never an LLM."""
    if sal.max_drop < DIFFUSE_BELOW:
        return [
            {
                "id": "audio.diffuse",
                "text": "No single part of the sound drives the score: hiding any one area barely changes it.",
            }
        ]
    mass = [max(d, 0.0) for d in sal.drops]
    total = sum(mass) or 1.0
    by_band = [sum(mass[r * sal.cols : (r + 1) * sal.cols]) / total for r in range(sal.rows)]
    by_slot = [sum(mass[r * sal.cols + c] for r in range(sal.rows)) / total for c in range(sal.cols)]
    edges = sal.bands_hz
    high = sum(share for share, lo in zip(by_band, edges[:-1], strict=True) if lo >= 4000)
    low = sum(share for share, hi in zip(by_band, edges[1:], strict=True) if hi <= 300)
    out: list[dict[str, str]] = []
    if high >= 0.5:
        out.append(
            {
                "id": "audio.high_band",
                "text": "Most of the evidence is above 4 kHz, where voice generators often leave artefacts.",
            }
        )
    elif low >= 0.5:
        out.append(
            # Not "outside the voice": voice pitch (about 85-255 Hz) lives in this band too.
            {"id": "audio.low_band", "text": "Most of the evidence is below 300 Hz: voice pitch, hum and room tone."}
        )
    else:
        out.append(
            {"id": "audio.voice_band", "text": "Most of the evidence is in the main voice range (300 Hz-4 kHz)."}
        )
    peak = max(range(sal.cols), key=lambda c: by_slot[c])
    if by_slot[peak] >= 0.6:
        t0, t1 = sal.time_edges[peak], sal.time_edges[peak + 1]
        # One decimal: slots of a short tail window are a fraction of a second ("8 s and 8 s" before).
        out.append({"id": "audio.moment", "text": f"Most of it is concentrated between {t0:.1f} s and {t1:.1f} s."})
    return out
