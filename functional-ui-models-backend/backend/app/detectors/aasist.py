"""A6. Second audio anti-spoofing model: AASIST (docs/features/01-detection.md).

AASIST (Jung et al., ICASSP 2022; github.com/clovaai/aasist, MIT) reads the raw 16 kHz
waveform through learnable sinc filters and spectro-temporal graph attention: a different
architecture and training set (ASVspoof 2019 LA) from the wav2vec2 model, which is the point
of an ensemble (A5). It adds a second ``synthetic_speech`` entry to ``scores[]``, combined by
``MML_AGGREGATION``; ``details.models_agree`` reports when the two disagree.

* Weights: ``AASIST.pth`` (1.3 MB, ~300k parameters), from the upstream repository, pinned by
  SHA-256 (``MML_AASIST_SHA256``) and loaded with ``weights_only=True``.
* Input: the authors' evaluation pads each clip by **repeating** it to 64 600 samples (4.04 s)
  or truncates it. Here a clip is cut into 4.04 s windows; when it is longer than one window, the
  last window is the clip's final 4.04 s (overlapping the one before) rather than a short tail.
  Tiling a 0.7 s tail 90 times is nothing like AASIST's training audio: on a real speaker it
  scored 0.999 "fake" that way. Only a clip shorter than one window is repeat-padded, as upstream.
* Labels: upstream trains with ``bonafide = 1, spoof = 0``, so P(fake) = softmax[:, 0]. AASIST
  ships no label map, so that order is declared here and run through ``check_label_map``.
* Memory: negligible next to the 5.2 GB budget (a few MB resident); CPU ~tens of ms per window.
"""

from __future__ import annotations

import hashlib
import pathlib
from typing import Any

from app.core.errors import AnalysisError
from app.detectors.audio import MIN_SAMPLES, SR, HFAudioDetector
from app.detectors.base import DetectionResult, SegmentScore, check_label_map

NB_SAMP = 64_600  # the authors' evaluation length (model_config.nb_samp)
# Upstream config/AASIST.conf "model_config", the architecture AASIST.pth belongs to. Kept in code
# rather than read from a downloaded file, so the only downloaded input is the pinned weights.
MODEL_CONFIG: dict[str, Any] = {
    "architecture": "AASIST",
    "nb_samp": NB_SAMP,
    "first_conv": 128,
    "filts": [70, [1, 32], [32, 32], [32, 64], [64, 64]],
    "gat_dims": [64, 32],
    "pool_ratios": [0.5, 0.7, 0.5, 0.5],
    "temperatures": [2.0, 2.0, 100.0, 100.0],
}
ID2LABEL = {0: "spoof", 1: "bonafide"}
SPOOF_INDEX = 0


def pad_repeat(x: Any) -> Any:
    """Upstream's eval padding: tile the clip until it is NB_SAMP long, or truncate it."""
    import numpy as np  # noqa: PLC0415

    x = np.asarray(x, dtype=np.float32)
    if x.shape[0] >= NB_SAMP:
        return x[:NB_SAMP]
    reps = NB_SAMP // max(1, x.shape[0]) + 1
    return np.tile(x, reps)[:NB_SAMP]


def windows(n: int) -> list[tuple[int, int]]:
    """(start, end) sample ranges: full NB_SAMP windows, the last one aligned to the clip's end."""
    if n <= NB_SAMP:
        return [(0, n)]
    starts = list(range(0, n - NB_SAMP + 1, NB_SAMP))
    if starts[-1] + NB_SAMP < n:
        starts.append(n - NB_SAMP)
    return [(s, s + NB_SAMP) for s in starts]


class AasistDetector(HFAudioDetector):
    """Same windowing and contract as the primary audio detector; only the network differs."""

    def __init__(self, weights_path: str, sha256: str | None, window_s: float = 4.0):
        super().__init__("clovaai/aasist", None, "cpu", window_s)
        self.weights_path, self.sha256 = weights_path, sha256
        self.revision = f"sha256:{sha256[:12]}" if sha256 else "unpinned"
        self.model: Any = None

    def load(self) -> None:
        import torch  # noqa: PLC0415

        from app.detectors.aasist_net import Model  # noqa: PLC0415

        path = pathlib.Path(self.weights_path)
        if not path.is_file():
            raise RuntimeError("AASIST weights are missing: run python -m scripts.download_models --aasist")
        if self.sha256 and hashlib.sha256(path.read_bytes()).hexdigest() != self.sha256:
            raise RuntimeError("AASIST weights failed the SHA-256 check; refusing to load.")
        check_label_map(ID2LABEL)  # spoof -> fake, bonafide -> real
        model = Model(MODEL_CONFIG)
        model.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
        self.model = model.eval()
        self.num_labels = 2

    def release(self) -> None:
        self.model = None

    def predict(self, path: str) -> DetectionResult:
        import numpy as np  # noqa: PLC0415

        from app.preprocessing.media import load_audio_16k  # noqa: PLC0415

        self.ensure_loaded()
        try:
            wav = load_audio_16k(path)
        except Exception as exc:  # noqa: BLE001 - soundfile/ffmpeg raise many types
            raise AnalysisError("Could not decode the audio.", 422) from exc
        if wav.size < MIN_SAMPLES:
            raise AnalysisError("Audio is shorter than 0.5 seconds.", 422)
        segments = [SegmentScore(s / SR, e / SR, self._score_chunk(wav[s:e])) for s, e in windows(len(wav))]
        p = float(np.mean([s.fake_probability for s in segments]))
        return DetectionResult(p, self.name, segments, extra={"duration_s": round(len(wav) / SR, 2)})

    def _logits(self, waves: list[Any]) -> Any:
        import numpy as np  # noqa: PLC0415
        import torch  # noqa: PLC0415

        self.ensure_loaded()
        batch = torch.from_numpy(np.stack([pad_repeat(w) for w in waves]))
        with torch.inference_mode():
            _, out = self.model(batch)
        return out

    def _score_chunk(self, chunk: Any) -> float:
        import torch  # noqa: PLC0415

        return float(torch.softmax(self._logits([chunk]), dim=1)[0, SPOOF_INDEX])

    def score_waveforms(self, waves: list[Any]) -> list[float]:
        logits = self._logits(waves)
        return [float(v) for v in (logits[:, SPOOF_INDEX] - logits[:, 1 - SPOOF_INDEX]).tolist()]

    def explain_audio(self, path: str, segments: list[Any], budget_s: float | None = None) -> Any:
        return None  # the B2 explanation is computed on the primary audio model only
