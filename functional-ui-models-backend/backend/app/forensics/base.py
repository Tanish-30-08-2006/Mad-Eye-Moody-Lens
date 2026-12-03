"""Extractor interface (docs/features/01-detection.md, "Cross-cutting design").

An extractor looks at the upload (and, for images, the decoded RGB image) and
returns findings. Rules every extractor follows:

* **Privacy.** Findings hold derived flags, categories and numbers. Never pixels,
  prompts, raw EXIF, GPS, author names or file names (CLAUDE.md privacy rules).
* **Indicators are not probabilities.** ``score`` stays ``None`` unless a signal has
  been calibrated by the benchmark (C1/C2); ``strength`` says how much to trust it.
* **Absence is not evidence of authenticity.** "No watermark" or "no manifest" is
  reported with ``strength="none"`` and ``direction="neutral"``.
* **Failures never fail the analysis.** The registry catches every exception.
"""

from __future__ import annotations

import importlib.util
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from app.schemas import Direction, Evidence, EvidenceKind, ForensicLayer, MediaType, Strength

if TYPE_CHECKING:  # pragma: no cover - typing only
    from PIL.Image import Image


@dataclass
class EvidenceContext:
    """What an extractor may look at. Built by the pipeline inside the worker."""

    path: str
    media_type: MediaType
    image: Image | None = None  # decoded RGB (images only)
    wav_path: str | None = None  # 16 kHz mono track (audio, or a video's soundtrack)
    mime: str | None = None


@dataclass
class ExtractorOutput:
    evidence: list[Evidence] = field(default_factory=list)
    layers: list[ForensicLayer] = field(default_factory=list)
    # Extra keys merged into AnalysisResult.details (derived values only).
    details: dict[str, Any] = field(default_factory=dict)


class ExtractorUnavailable(Exception):
    """Raised by ``run`` when an optional dependency or model is missing at run time."""


class EvidenceExtractor(ABC):
    """Base class. Subclasses set the class attributes and implement :meth:`run`."""

    name: str = ""
    kind: EvidenceKind = "metadata"
    media_types: tuple[MediaType, ...] = ("image", "audio", "video")
    # Python modules that must be importable; checked without importing them.
    requires: tuple[str, ...] = ()
    # Needs ctx.image / ctx.wav_path to be present.
    needs_image: bool = False
    needs_audio: bool = False

    def available(self) -> bool:
        return all(importlib.util.find_spec(mod) is not None for mod in self.requires)

    def applies(self, ctx: EvidenceContext) -> bool:
        if ctx.media_type not in self.media_types:
            return False
        if self.needs_image and ctx.image is None:
            return False
        return not (self.needs_audio and not ctx.wav_path)

    @abstractmethod
    def run(self, ctx: EvidenceContext) -> ExtractorOutput: ...

    # ----------------------------------------------------------- helpers
    def source(self, version: str | None = None) -> str:
        return f"{self.name} {version}".strip() if version else self.name

    def evidence(
        self,
        summary: str,
        strength: Strength,
        direction: Direction,
        details: dict[str, Any] | None = None,
        score: float | None = None,
        version: str | None = None,
        kind: EvidenceKind | None = None,
    ) -> Evidence:
        return Evidence(
            kind=kind or self.kind,
            source=self.source(version),
            summary=summary,
            strength=strength,
            direction=direction,
            score=None if score is None else round(float(score), 4),
            details=details or {},
        )


def module_version(module: str) -> str | None:
    """Installed distribution version of an optional dependency (for ``source``)."""
    from importlib import metadata  # noqa: PLC0415

    names = {"c2pa": "c2pa-python", "imwatermark": "invisible-watermark"}
    try:
        return metadata.version(names.get(module, module))
    except metadata.PackageNotFoundError:
        return None
