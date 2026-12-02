"""C1 runners: score samples with the *production* classes (docs/features/03-evaluation.md).

The code being benchmarked is the code that ships: detectors come from
``app.detectors.registry.get_registry()`` and evidence extractors from
``app.forensics.registry``. Nothing here re-implements a model or an indicator.

Targets
* ``image`` / ``face`` / ``audio`` / ``video``: the model's fake probability.
* ``pipeline-image``: the full image pipeline's aggregated score (max or weighted), i.e.
  exactly what the user sees; decides the open "max vs weighted" item.
* any extractor name (``ela``, ``noise_residual``, ``spectrum``, ``jpeg``, ``watermark_image``,
  ``c2pa``, ``metadata``, ``container``): the indicator's raw statistic (below), so each
  indicator's AUC is measured before the UI may rank it (A3 "Risks").
"""

from __future__ import annotations

import platform
import sys
import time
from collections.abc import Callable, Iterable, Iterator
from dataclasses import dataclass, field
from typing import Any

from app.schemas import MediaType
from bench.datasets import IMAGE_EXT, VIDEO_EXT, Sample

DETECTOR_TARGETS = ("image", "face", "audio", "video")
PIPELINE_TARGETS = ("pipeline-image",)
# Raw statistic per extractor (from Evidence.details); higher = more suspicious.
INDICATOR_KEYS: dict[str, str] = {
    "ela": "ratio",
    "noise_residual": "ratio",
    "spectrum": "peak_z",
    "jpeg": "double_compression",
}
ORDINAL = {"strong": 3.0, "moderate": 2.0, "weak": 1.0, "none": 0.0}


class Skip(Exception):
    """The sample can't be scored by this target (no face, unreadable): counted, not fatal."""


@dataclass
class Scored:
    sample: Sample
    score: float
    seconds: float
    group: dict[str, str] = field(default_factory=dict)


@dataclass
class RunStats:
    skipped: int = 0
    skip_reasons: dict[str, int] = field(default_factory=dict)
    peak_rss_mb: float = 0.0


def peak_rss_mb() -> float:
    """Peak resident set size of this process, in MB.

    Unix: ``resource`` (ru_maxrss is KB on Linux, bytes on macOS). Windows has no ``resource``
    module, so the peak working set comes from the Win32 API through ctypes (no extra dependency).
    0.0 means "not measured" on any other platform.
    """
    if sys.platform == "win32":
        return _windows_peak_working_set_mb()
    try:
        import resource  # noqa: PLC0415 - Unix-only module
    except ImportError:
        return 0.0
    raw = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return raw / (1024 * 1024) if platform.system() == "Darwin" else raw / 1024


def _windows_peak_working_set_mb() -> float:
    """PeakWorkingSetSize from GetProcessMemoryInfo (psapi), the Windows counterpart of ru_maxrss."""
    if sys.platform != "win32":  # also tells type checkers that ctypes.WinDLL exists below
        return 0.0
    import ctypes  # noqa: PLC0415
    from ctypes import wintypes  # noqa: PLC0415

    class Counters(ctypes.Structure):
        _fields_ = [
            ("cb", wintypes.DWORD),
            ("PageFaultCount", wintypes.DWORD),
            ("PeakWorkingSetSize", ctypes.c_size_t),
            ("WorkingSetSize", ctypes.c_size_t),
            ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
            ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
            ("PagefileUsage", ctypes.c_size_t),
            ("PeakPagefileUsage", ctypes.c_size_t),
        ]

    counters = Counters()
    counters.cb = ctypes.sizeof(Counters)
    kernel32 = ctypes.WinDLL("kernel32")
    psapi = ctypes.WinDLL("psapi")
    kernel32.GetCurrentProcess.restype = wintypes.HANDLE
    psapi.GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(Counters), wintypes.DWORD]
    psapi.GetProcessMemoryInfo.restype = wintypes.BOOL
    if not psapi.GetProcessMemoryInfo(kernel32.GetCurrentProcess(), ctypes.byref(counters), counters.cb):
        return 0.0
    return counters.PeakWorkingSetSize / (1024 * 1024)


def ordinal(evidence: list[Any]) -> float:
    """Signed strength: +3 strong fake ... 0 nothing ... -3 strong real (for c2pa, metadata, ...)."""
    best = 0.0
    for ev in evidence:
        sign = {"fake": 1.0, "real": -1.0}.get(ev.direction, 0.0)
        value = sign * ORDINAL[ev.strength]
        if abs(value) > abs(best):
            best = value
    return best


def image_slices(path: str) -> dict[str, str]:
    """Automatic slices for images: format and resolution bucket (header only, no decode)."""
    from PIL import Image  # noqa: PLC0415

    try:
        with Image.open(path) as im:
            side = max(im.size)
            fmt = (im.format or "unknown").lower()
    except Exception:  # noqa: BLE001 - the scorer reports the real error
        return {}
    bucket = "<=256" if side <= 256 else "<=1024" if side <= 1024 else ">1024"
    return {"format": fmt, "resolution": bucket}


def _rgb(path: str):  # type: ignore[no-untyped-def]
    from PIL import Image  # noqa: PLC0415

    with Image.open(path) as im:
        return im.convert("RGB")


def detector_scorer(target: str) -> Callable[[str], float]:
    from app.detectors.registry import get_registry  # noqa: PLC0415

    reg = get_registry()
    if target == "image":
        reg["image"].ensure_loaded()
        return lambda path: float(reg["image"].predict_pil(_rgb(path)))
    if target == "face":
        reg["face"].ensure_loaded()

        def face(path: str) -> float:
            faces = reg["face"].detect(_rgb(path))
            if not faces:
                raise Skip("no face")
            return float(max(f.fake_probability for f in faces))

        return face
    if target == "audio":
        reg["audio"].ensure_loaded()
        return lambda path: float(reg["audio"].predict(path).fake_probability)
    reg["video"].ensure_loaded()
    return lambda path: float(reg["video"].analyse(path).result.fake_probability)


def pipeline_scorer() -> Callable[[str], float]:
    from app.services.pipelines import run_image  # noqa: PLC0415

    return lambda path: float(run_image(path, "0" * 32).result.fake_probability)


def extractor_scorer(name: str) -> Callable[[str], float]:
    from app.forensics.base import EvidenceContext  # noqa: PLC0415
    from app.forensics.registry import _catalogue  # noqa: PLC0415

    catalogue = _catalogue()
    if name not in catalogue:
        raise ValueError(f"unknown target {name!r}; extractors: {sorted(catalogue)}")
    ex = catalogue[name]()
    if not ex.available():
        raise RuntimeError(f"extractor {name!r} needs {ex.requires}, which are not installed")

    def score(path: str) -> float:
        suffix = "." + path.lower().rsplit(".", 1)[-1]
        media: MediaType = "image" if suffix in IMAGE_EXT else "video" if suffix in VIDEO_EXT else "audio"
        ctx = EvidenceContext(path=path, media_type=media, image=_rgb(path) if media == "image" else None)
        if not ex.applies(ctx):
            raise Skip("not applicable")
        out = ex.run(ctx)
        if not out.evidence:
            raise Skip("no finding")
        key = INDICATOR_KEYS.get(name)
        if key is not None and key in out.evidence[0].details:
            return float(out.evidence[0].details[key])
        if name == "watermark_image":
            return float(-out.evidence[0].details["hamming_distance"])  # closer to the SDXL bits = higher
        return ordinal(out.evidence)

    return score


def scorer_for(target: str) -> Callable[[str], float]:
    if target in DETECTOR_TARGETS:
        return detector_scorer(target)
    if target in PIPELINE_TARGETS:
        return pipeline_scorer()
    return extractor_scorer(target)


def is_probability(target: str) -> bool:
    """Bands and calibration only make sense for model probabilities, not raw indicators."""
    return target in DETECTOR_TARGETS or target in PIPELINE_TARGETS


def run(
    target: str,
    samples: Iterable[Sample],
    scorer: Callable[[str], float] | None = None,
    progress: Callable[[int], None] | None = None,
) -> tuple[list[Scored], RunStats]:
    fn = scorer or scorer_for(target)
    stats = RunStats()
    out: list[Scored] = []
    for i, sample in enumerate(_iter(samples)):
        t0 = time.perf_counter()
        try:
            value = fn(sample.path)
        except Skip as exc:
            stats.skipped += 1
            stats.skip_reasons[str(exc)] = stats.skip_reasons.get(str(exc), 0) + 1
            continue
        except Exception as exc:  # noqa: BLE001 - one bad file must not end a long run
            stats.skipped += 1
            reason = type(exc).__name__
            stats.skip_reasons[reason] = stats.skip_reasons.get(reason, 0) + 1
            continue
        group = dict(sample.group)
        if sample.path.lower().endswith(tuple(IMAGE_EXT)):
            group = {**image_slices(sample.path), **group}
        out.append(Scored(sample, value, time.perf_counter() - t0, group))
        if progress:
            progress(i + 1)
    stats.peak_rss_mb = peak_rss_mb()
    return out, stats


def _iter(samples: Iterable[Sample]) -> Iterator[Sample]:
    yield from samples
