"""Synthetic-speech detector: MelodyMachine/Deepfake-audio-detection-V2 (wav2vec2-family).

Audio is decoded at 16 kHz mono and scored in fixed windows (default 4 s) so
the frontend can plot where in the clip the synthetic speech sits. A trailing
piece shorter than 0.5 s is dropped; clips shorter than 0.5 s are rejected.
"""

from __future__ import annotations

import time
from collections.abc import Callable
from typing import Any

from app.core.errors import AnalysisError
from app.core.metrics import MODEL_SECONDS
from app.detectors.base import DetectionResult, Detector, SegmentScore, check_label_map, fake_prob_from_scores

SR = 16_000
MIN_SAMPLES = SR // 2  # 0.5 s


def score_audio(
    path: str, name: str, window_samples: int, score_window: Callable[[Any], float], *, duration_weighted: bool = False
) -> DetectionResult:
    import librosa  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415

    try:
        wav, _ = librosa.load(path, sr=SR, mono=True)
    except Exception as exc:
        raise AnalysisError("Could not decode the audio.", 422) from exc
    if wav.size < MIN_SAMPLES:
        raise AnalysisError("Audio is shorter than 0.5 seconds.", 422)

    segments: list[SegmentScore] = []
    for start in range(0, len(wav), window_samples):
        chunk = wav[start : start + window_samples]
        if len(chunk) < MIN_SAMPLES:
            break
        t0 = time.perf_counter()
        probability = score_window(chunk)
        MODEL_SECONDS.labels(name).observe(time.perf_counter() - t0)
        segments.append(SegmentScore(start / SR, (start + len(chunk)) / SR, probability))

    scores = [s.fake_probability for s in segments]
    weights = [s.end - s.start for s in segments] if duration_weighted else None
    p = float(np.average(scores, weights=weights))
    return DetectionResult(p, name, segments, extra={"duration_s": round(len(wav) / SR, 2)})


class HFAudioDetector(Detector):
    media_type = "audio"

    def __init__(self, model_id: str, revision: str | None = None, device: str = "cpu", window_s: float = 4.0):
        super().__init__()
        self.name = model_id
        self.revision = revision or "unpinned"
        self._revision_arg = revision
        self.device = device
        self.window_s = window_s
        self.pipe: Any = None
        self.num_labels = 2

    def load(self) -> None:
        from transformers import pipeline  # noqa: PLC0415

        self.pipe = pipeline(
            "audio-classification",
            model=self.name,
            revision=self._revision_arg,
            device=0 if self.device == "cuda" else -1,
            trust_remote_code=False,
        )
        id2label = self.pipe.model.config.id2label
        check_label_map(id2label)
        self.num_labels = len(id2label)

    def predict(self, path: str) -> DetectionResult:
        self.ensure_loaded()

        def score_window(chunk: Any) -> float:
            scores = self.pipe({"raw": chunk, "sampling_rate": SR}, top_k=self.num_labels)
            return fake_prob_from_scores(scores)

        return score_audio(path, self.name, int(self.window_s * SR), score_window)
