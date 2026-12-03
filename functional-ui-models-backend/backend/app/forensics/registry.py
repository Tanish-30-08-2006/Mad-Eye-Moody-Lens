"""Builds the enabled extractors once per process and runs them with isolation.

* Order is the order of ``MML_FORENSICS_ENABLED``: put cheap, decisive extractors
  (C2PA, metadata) first so the time budget never starves them.
* An extractor that raises, or whose optional library is missing, is skipped and
  its name recorded in ``details.evidence_skipped`` (never in a user message).
* ``MML_FORENSICS_TIME_BUDGET_S`` caps the total; the fast queue has a 25 s soft limit.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field
from typing import Any

from app.core import tracing
from app.core.config import settings
from app.core.logging import get_logger
from app.core.metrics import ANALYSIS_SECONDS
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorUnavailable
from app.schemas import Evidence, ForensicLayer

log = get_logger(__name__)

_lock = threading.Lock()
_extractors: list[EvidenceExtractor] | None = None


def _catalogue() -> dict[str, type[EvidenceExtractor]]:
    # Imported here so the modules (and their lazy heavy imports) load in workers only.
    from app.forensics.c2pa_check import C2paExtractor  # noqa: PLC0415
    from app.forensics.container import ContainerExtractor  # noqa: PLC0415
    from app.forensics.ela import ElaExtractor  # noqa: PLC0415
    from app.forensics.jpeg import JpegExtractor  # noqa: PLC0415
    from app.forensics.known_match import KnownMatchExtractor  # noqa: PLC0415
    from app.forensics.lip_sync import LipSyncExtractor  # noqa: PLC0415
    from app.forensics.metadata import MetadataExtractor  # noqa: PLC0415
    from app.forensics.noise_residual import NoiseResidualExtractor  # noqa: PLC0415
    from app.forensics.rppg import RppgExtractor  # noqa: PLC0415
    from app.forensics.spectrum import SpectrumExtractor  # noqa: PLC0415
    from app.forensics.watermark_audio import AudioWatermarkExtractor  # noqa: PLC0415
    from app.forensics.watermark_image import ImageWatermarkExtractor  # noqa: PLC0415

    classes: list[type[EvidenceExtractor]] = [
        KnownMatchExtractor,
        C2paExtractor,
        MetadataExtractor,
        ContainerExtractor,
        ImageWatermarkExtractor,
        AudioWatermarkExtractor,
        ElaExtractor,
        NoiseResidualExtractor,
        SpectrumExtractor,
        JpegExtractor,
        LipSyncExtractor,
        RppgExtractor,
    ]
    return {cls.name: cls for cls in classes}


def get_extractors() -> list[EvidenceExtractor]:
    """Enabled extractors, in configured order; built once per process (lock-guarded)."""
    global _extractors
    if _extractors is None:
        with _lock:
            if _extractors is None:
                catalogue = _catalogue()
                unknown = [n for n in settings.forensics_enabled if n not in catalogue]
                if unknown:
                    log.warning("unknown_extractors_ignored", names=unknown)
                _extractors = [catalogue[n]() for n in settings.forensics_enabled if n in catalogue]
    return _extractors


def reset() -> None:
    """Tests change MML_FORENSICS_ENABLED between cases."""
    global _extractors
    with _lock:
        _extractors = None


@dataclass
class EvidenceBundle:
    evidence: list[Evidence] = field(default_factory=list)
    layers: list[ForensicLayer] = field(default_factory=list)
    details: dict[str, Any] = field(default_factory=dict)
    skipped: list[str] = field(default_factory=list)

    def extend(self, other: EvidenceBundle) -> None:
        self.evidence.extend(other.evidence)
        self.layers.extend(other.layers)
        self.details.update(other.details)
        self.skipped.extend(other.skipped)


def run_extractors(ctx: EvidenceContext, only: tuple[str, ...] | None = None) -> EvidenceBundle:
    """Run every applicable extractor; never raises."""
    bundle = EvidenceBundle()
    started = time.perf_counter()
    for ex in get_extractors():
        if only is not None and ex.name not in only:
            continue
        if not ex.applies(ctx):
            continue
        if not ex.available():
            bundle.skipped.append(ex.name)
            continue
        if time.perf_counter() - started > settings.forensics_time_budget_s:
            bundle.skipped.append(ex.name)
            log.warning("evidence_budget_exceeded", extractor=ex.name)
            continue
        t0 = time.perf_counter()
        try:
            with tracing.span("evidence.extractor", **{"mml.extractor": ex.name, "mml.media_type": ctx.media_type}):
                out = ex.run(ctx)
        except ExtractorUnavailable:
            bundle.skipped.append(ex.name)
            continue
        except Exception:  # noqa: BLE001 - evidence must never fail the analysis
            log.warning("extractor_failed", extractor=ex.name, exc_info=True)
            bundle.skipped.append(ex.name)
            continue
        finally:
            ANALYSIS_SECONDS.labels(ctx.media_type, f"evidence_{ex.name}").observe(time.perf_counter() - t0)
        bundle.evidence.extend(out.evidence)
        bundle.layers.extend(out.layers)
        bundle.details.update(out.details)
    if bundle.skipped:
        bundle.details["evidence_skipped"] = sorted(set(bundle.skipped))
    return bundle
