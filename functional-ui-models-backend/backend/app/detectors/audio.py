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
from app.detectors.base import (
    DetectionResult,
    Detector,
    SegmentScore,
    check_label_map,
    fake_prob_from_scores,
    label_is_fake,
)

SR = 16_000
MIN_SAMPLES = SR // 2  # 0.5 s


def score_audio(
    path: str, name: str, window_samples: int, score_window: Callable[[Any], float], *, duration_weighted: bool = False
) -> DetectionResult:
    import numpy as np  # noqa: PLC0415

    from app.preprocessing.media import load_audio_16k  # noqa: PLC0415

    try:
        wav = load_audio_16k(path)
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

    def release(self) -> None:
        """D3: drop the weights; ``ensure_loaded`` reloads them from the local cache (offline)."""
        self.pipe = None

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
        import numpy as np  # noqa: PLC0415

        from app.preprocessing.media import load_audio_16k  # noqa: PLC0415

        self.ensure_loaded()
        try:
            wav = load_audio_16k(path)  # libsndfile, or ffmpeg for M4A/AAC
        except Exception as exc:  # noqa: BLE001 – soundfile/ffmpeg raise many types
            raise AnalysisError("Could not decode the audio.", 422) from exc
        if wav.size < MIN_SAMPLES:
            raise AnalysisError("Audio is shorter than 0.5 seconds.", 422)

        win = int(self.window_s * SR)
        segments: list[SegmentScore] = []
        for start in range(0, len(wav), win):
            chunk = wav[start : start + win]
            if len(chunk) < MIN_SAMPLES:  # drop a tiny trailing piece
                break
            t0 = time.perf_counter()
            p = self._score_chunk(chunk)
            MODEL_SECONDS.labels(self.name).observe(time.perf_counter() - t0)
            segments.append(SegmentScore(start / SR, (start + len(chunk)) / SR, p))

        p = float(np.mean([s.fake_probability for s in segments]))
        return DetectionResult(p, self.name, segments, extra={"duration_s": round(len(wav) / SR, 2)})

    def _score_chunk(self, chunk: Any) -> float:
        """The runtime-specific step (D1: ``OnnxAudioDetector`` overrides this and score_waveforms)."""
        return fake_prob_from_scores(self.pipe({"raw": chunk, "sampling_rate": SR}, top_k=self.num_labels))

    # ------------------------------------------------- B2 audio explanation
    def score_waveforms(self, waves: list[Any]) -> list[float]:
        """Log-odds of "synthetic" for a batch of 16 kHz waveforms in one forward pass.

        Log-odds, not probability: near P = 1 the softmax saturates and occlusion drops vanish.
        """
        import torch  # noqa: PLC0415

        self.ensure_loaded()
        model, fe = self.pipe.model, self.pipe.feature_extractor
        is_fake = [label_is_fake(str(model.config.id2label[i])) for i in range(len(model.config.id2label))]
        fake = [i for i, f in enumerate(is_fake) if f]
        real = [i for i, f in enumerate(is_fake) if not f]
        inputs = fe(list(waves), sampling_rate=SR, return_tensors="pt", padding=True)
        with torch.inference_mode():
            logits = model(**inputs).logits
            log_odds = torch.logsumexp(logits[:, fake], dim=1) - torch.logsumexp(logits[:, real], dim=1)
        return [float(v) for v in log_odds.cpu().tolist()]

    def explain_audio(self, path: str, segments: list[SegmentScore], budget_s: float | None = None) -> Any:
        """Occlusion saliency for the most suspicious window; None if there is nothing to explain."""
        from app.explain.audio import occlusion  # noqa: PLC0415
        from app.preprocessing.media import load_audio_16k  # noqa: PLC0415

        if not segments:
            return None
        top = max(segments, key=lambda s: s.fake_probability)
        wav = load_audio_16k(path)
        chunk = wav[int(top.start * SR) : int(top.end * SR)]
        if len(chunk) < SR:  # under a second: four 1 s slots would be meaningless
            return None
        return occlusion(self.score_waveforms, chunk, top.start, budget_s=budget_s)
