"""Detector interface and label mapping (design doc Section 3).

Every model sits behind :class:`Detector`, so swapping a model is a config
change. Heavy libraries (torch, transformers, librosa, OpenCV) are imported
inside ``load()`` / methods only: the API process imports this module for
type hints without pulling PyTorch into memory.
"""

from __future__ import annotations

import re
import threading
import time
from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

# Tokens that identify a "fake" vs "real" class across model vocabularies
# (fake/real, artificial/human, spoof/bonafide, ...). REAL wins on overlap.
FAKE_TOKENS = {"fake", "artificial", "ai", "synthetic", "deepfake", "spoof", "generated", "manipulated"}
REAL_TOKENS = {"real", "human", "bonafide", "bona", "authentic", "genuine", "original"}


def label_is_fake(label: str) -> bool:
    """Map a model's class label to fake (True) / real (False); unknown labels raise."""
    tokens = set(re.split(r"[^a-z]+", label.lower()))
    if tokens & REAL_TOKENS:
        return False
    if tokens & FAKE_TOKENS:
        return True
    raise ValueError(f"Cannot map label {label!r} to real/fake; add it to FAKE_TOKENS or REAL_TOKENS.")


def fake_prob_from_scores(scores: list[dict[str, Any]]) -> float:
    """scores: [{'label': ..., 'score': ...}, ...] from a HF pipeline (all classes)."""
    p = sum(float(s["score"]) for s in scores if label_is_fake(str(s["label"])))
    return float(min(max(p, 0.0), 1.0))


def check_label_map(id2label: dict[int, str]) -> None:
    """Start-up self-check: every label must map, and exactly one side must be fake.

    Run once when a worker loads a model; a failure keeps ``loaded=False`` so an
    inverted or unknown model can never silently flip verdicts.
    """
    mapped = [label_is_fake(lbl) for lbl in id2label.values()]
    if not any(mapped) or all(mapped):
        raise ValueError(f"Label map {id2label} must contain both a fake and a real class.")


@dataclass
class SegmentScore:
    start: float  # seconds
    end: float
    fake_probability: float


@dataclass
class DetectionResult:
    fake_probability: float
    model_name: str
    segments: list[SegmentScore] = field(default_factory=list)
    extra: dict[str, Any] = field(default_factory=dict)


@dataclass
class FaceScore:
    """One scored face: its crop box in original pixels, its score and the crop.

    The crop lives in memory only (for Grad-CAM in the same task) and is never stored.
    """

    box: tuple[int, int, int, int]
    fake_probability: float
    crop: Any = None  # PIL.Image.Image


@dataclass
class FrameFaces:
    time_s: float
    faces: list[FaceScore]

    @property
    def max_probability(self) -> float:
        return max(f.fake_probability for f in self.faces)


@dataclass
class VideoAnalysis:
    result: DetectionResult
    frames: list[FrameFaces]


ProgressFn = Callable[[float], None]
CancelFn = Callable[[], bool]


class Detector(ABC):
    """Base class: thread-safe lazy loading + identity for heartbeats and results.

    D3 (docs/features/04-performance.md): ``last_used`` (monotonic) is stamped by every
    ``ensure_loaded`` call, which every prediction makes, so the memory manager can find
    idle models; ``unload`` drops the weights under the same lock as ``load``; and
    ``load_failed`` lets heartbeats tell "not loaded yet" from "cannot load".
    """

    name: str = "unnamed"
    media_type: str = "unknown"
    revision: str = "unpinned"

    def __init__(self) -> None:
        self._loaded = False
        self._lock = threading.Lock()
        self.last_used = 0.0
        self.load_failed = False

    @property
    def loaded(self) -> bool:
        return self._loaded

    def ensure_loaded(self) -> None:
        self.last_used = time.monotonic()
        # Double-checked locking: concurrent first calls load the model once.
        if self._loaded:
            return
        with self._lock:
            if not self._loaded:
                try:
                    self.load()
                except Exception:
                    self.load_failed = True  # heartbeats report it: /ready must not count on this model
                    raise
                self._loaded = True
                self.load_failed = False

    @abstractmethod
    def load(self) -> None: ...

    # ------------------------------------------------------------------ D3 unloading
    def release(self) -> None:
        """Drop every reference to the weights. Override in detectors that can be unloaded."""
        raise NotImplementedError

    @property
    def unloadable(self) -> bool:
        return type(self).release is not Detector.release

    def unload(self) -> bool:
        """Free the model; the next ``ensure_loaded`` reloads it. False if it wasn't loaded.

        The caller (``app.services.memory``) guarantees no task is mid-prediction: unloading
        under a running forward pass would pull the weights out from under it.
        """
        if not self.unloadable:
            raise TypeError(f"{type(self).__name__} cannot be unloaded")
        with self._lock:
            if not self._loaded:
                return False
            self.release()
            self._loaded = False
            return True
