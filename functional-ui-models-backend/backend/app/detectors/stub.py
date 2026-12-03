"""Deterministic stand-ins for the real detectors (``MML_DETECTOR_BACKEND=stub``).

Used by CI, the integration test stack and frontend development on machines
without the model weights. They implement the same methods as the real
detectors, import no ML libraries, and return fixed, configurable scores so
every API path (verdict bands, timelines, Grad-CAM, errors) can be exercised.
"""

from __future__ import annotations

import math
import os
from typing import Any

from app.core.errors import AnalysisError, Cancelled, NoFaceFound
from app.detectors.base import (
    CancelFn,
    DetectionResult,
    Detector,
    FaceScore,
    FrameFaces,
    ProgressFn,
    SegmentScore,
    VideoAnalysis,
)


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


# B1 stubs: a distinct warm spot per method, and fixed faithfulness (EigenCAM's marked low,
# so the UI's "may not reflect what the model used" path is exercised without torch).
_STUB_SPOT = {"gradcam": (112, 96), "gradcampp": (100, 100), "eigencam": (140, 120), "scorecam": (90, 80)}


def _stub_explain(n: int, methods: list[str], faithfulness: bool, p: float) -> Any:
    import numpy as np  # noqa: PLC0415

    from app.explain.cam import ExplainResult  # noqa: PLC0415 - pure dataclass, no torch

    yy, xx = np.mgrid[0:224, 0:224]
    maps, checks = {}, {}
    for m in methods:
        cx, cy = _STUB_SPOT.get(m, (112, 112))
        blob = np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * 40.0**2))).astype("float32")
        maps[m] = [blob for _ in range(n)]
        low = m == "eigencam"
        check = {"fraction": 0.2, "original": p, "deletion_drop": 0.01 if low else 0.3, "random_drop": 0.05,
                 "applicable": p >= 0.5, "low": low and p >= 0.5}  # fmt: skip
        checks[m] = [dict(check) if faithfulness else None for _ in range(n)]
    return ExplainResult(maps=maps, faithfulness=checks)


class StubImageDetector(Detector):
    media_type = "image"

    def __init__(self, name: str, p: float | None = None):
        super().__init__()
        self.name, self.revision = name, "stub"
        self.p = p if p is not None else _env_float("MML_STUB_IMAGE_P", 0.9)

    def release(self) -> None:  # D3 tests: nothing to free, but unloadable like a real model
        pass

    def load(self) -> None:
        pass

    def predict_pil(self, img: Any) -> float:
        self.ensure_loaded()  # as the real detectors do (D3 relies on it: last_used + reload)
        return self.p

    LAYER_NAME = "stub"

    def explain_methods(self, img: Any, methods: list[str], faithfulness: bool = True, scorecam_top_k: int = 32) -> Any:
        return _stub_explain(1, methods, faithfulness, self.p)


class StubFaceDetector(Detector):
    """Finds one face covering the centre half of any image unless faces=False."""

    media_type = "face"

    def __init__(self, name: str, p: float | None = None, faces: bool = True):
        super().__init__()
        self.name, self.revision = name, "stub"
        self.p = p if p is not None else _env_float("MML_STUB_FACE_P", 0.8)
        self.faces = faces

    def release(self) -> None:  # D3 tests: nothing to free, but unloadable like a real model
        pass

    def load(self) -> None:
        pass

    def detect(self, img: Any) -> list[FaceScore]:
        self.ensure_loaded()
        if not self.faces:
            return []
        w, h = img.size
        box = (w // 4, h // 4, 3 * w // 4, 3 * h // 4)
        return [FaceScore(box=box, fake_probability=self.p, crop=img.crop(box))]

    LAYER_NAME = "stub"

    def explain_methods(
        self, faces: list[FaceScore], methods: list[str], faithfulness: bool = True, scorecam_top_k: int = 32
    ) -> Any:
        return _stub_explain(len(faces), methods, faithfulness, self.p)

    def explain(self, faces: list[FaceScore]) -> list[Any]:
        import numpy as np  # noqa: PLC0415

        yy, xx = np.mgrid[0:224, 0:224]
        blob = np.exp(-(((xx - 112) ** 2 + (yy - 96) ** 2) / (2 * 40.0**2)))  # one warm spot
        return [blob.astype("float32") for _ in faces]


class StubAudioDetector(Detector):
    media_type = "audio"

    def __init__(self, name: str, p: float | None = None, window_s: float = 4.0):
        super().__init__()
        self.name, self.revision = name, "stub"
        self.p = p if p is not None else _env_float("MML_STUB_AUDIO_P", 0.2)
        self.window_s = window_s

    def release(self) -> None:  # D3 tests: nothing to free, but unloadable like a real model
        pass

    def load(self) -> None:
        pass

    def predict(self, path: str) -> DetectionResult:
        import soundfile as sf  # noqa: PLC0415

        self.ensure_loaded()

        try:
            info = sf.info(path)
            duration = info.frames / info.samplerate
        except Exception:  # noqa: BLE001 – non-WAV in stub mode: assume 8 s
            duration = 8.0
        if duration < 0.5:
            raise AnalysisError("Audio is shorter than 0.5 seconds.", 422)
        n = max(1, math.ceil(duration / self.window_s))
        segs = [SegmentScore(i * self.window_s, min((i + 1) * self.window_s, duration), self.p) for i in range(n)]
        return DetectionResult(self.p, self.name, segs, extra={"duration_s": round(duration, 2)})

    def explain_audio(self, path: str, segments: list[SegmentScore], budget_s: float | None = None) -> Any:
        """B2 stub: a fixed grid whose evidence sits in the 4-6 kHz band of the second slot."""
        from app.explain.audio import BANDS_HZ, TIME_SLOTS, AudioSaliency, hints  # noqa: PLC0415 - no torch

        if not segments:
            return None
        top = max(segments, key=lambda s: s.fake_probability)
        rows, cols = len(BANDS_HZ) - 1, TIME_SLOTS
        drops = [0.0] * (rows * cols)
        drops[4 * cols + 1] = 1.5  # log-odds; band 4 = 4-6 kHz, slot 1
        drops[5 * cols + 1] = 0.5
        width = (top.end - top.start) / cols
        sal = AudioSaliency(
            start=top.start,
            end=top.end,
            fake_probability=top.fake_probability,
            bands_hz=list(BANDS_HZ),
            time_edges=[round(top.start + c * width, 3) for c in range(cols + 1)],
            values=[round(d / 1.5, 4) for d in drops],
            drops=drops,
        )
        sal.hints = hints(sal)
        return sal


class StubVideoDetector(Detector):
    media_type = "video"

    def __init__(self, face: StubFaceDetector, n_frames: int = 24, threshold: float = 0.5):
        super().__init__()
        self.face, self.name, self.revision = face, face.name, "stub"
        self.n_frames, self.threshold = n_frames, threshold

    def load(self) -> None:
        self.face.ensure_loaded()  # as VideoDetector: a composite over the shared face instance

    @property
    def loaded(self) -> bool:
        return self._loaded and self.face.loaded

    def analyse(
        self, path: str, progress: ProgressFn | None = None, cancelled: CancelFn | None = None
    ) -> VideoAnalysis:
        from PIL import Image  # noqa: PLC0415

        if not self.face.faces:
            raise NoFaceFound()
        frame = Image.new("RGB", (320, 240), (128, 128, 128))
        frames, segs = [], []
        for k in range(self.n_frames):
            if cancelled and cancelled():
                raise Cancelled()
            t = k * 0.5
            p = round(0.5 + 0.3 * math.sin(k / 3), 4)  # a visible wave on the timeline
            faces = [FaceScore(box=(80, 60, 240, 180), fake_probability=p, crop=frame.crop((80, 60, 240, 180)))]
            frames.append(FrameFaces(time_s=t, faces=faces))
            segs.append(SegmentScore(t, t + 0.04, p))
            if progress:
                progress((k + 1) / self.n_frames)
        probs = [s.fake_probability for s in segs]
        mean = sum(probs) / len(probs)
        return VideoAnalysis(
            result=DetectionResult(
                mean,
                self.name,
                segs,
                extra={
                    "frames_sampled": self.n_frames,
                    "frames_with_face": self.n_frames,
                    "max_frame_probability": max(probs),
                    "fraction_flagged": sum(p >= self.threshold for p in probs) / len(probs),
                },
            ),
            frames=frames,
        )
