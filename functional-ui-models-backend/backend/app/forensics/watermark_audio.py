"""A2. Invisible audio watermark: Meta AudioSeal (docs/features/01-detection.md).

AudioSeal's pretrained detector (``audioseal_detector_16bits``, MIT licence since
April 2024) returns, for every sample, the probability that a watermark is present.
That localises marked spans, which the audio timeline (B2/F2) can shade.

Constraints this module keeps:

* **Pretrained only, offline.** The detector checkpoint is fetched once by
  ``scripts.download_models`` into ``AUDIOSEAL_CACHE_DIR`` (the models volume; the
  default ``XDG_CACHE_HOME`` is a tmpfs in the containers). If it isn't cached,
  the extractor is *skipped*: the worker never downloads at run time.
* **Integrity.** AudioSeal loads its checkpoint with ``torch.load(weights_only=False)``
  (pickle), so ``MML_AUDIOSEAL_DETECTOR_SHA256`` pins the file like the face weights.
  A mismatch refuses to load.
* **Memory.** The detector is ~35 MB. It runs for ``audio`` uploads only, i.e. in
  ``worker-fast`` (2.5 GB budget), not in ``worker-video``'s 1.75 GB.
* **CPU time.** Only the first ``MML_AUDIO_WATERMARK_MAX_S`` seconds are scanned.
* **Privacy.** The 16-bit payload is not kept (a provider could encode an account
  in it); only the detection, the marked fraction and the spans leave the worker.
"""

from __future__ import annotations

import hashlib
import threading
from hashlib import sha1
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from app.core.config import settings
from app.core.logging import get_logger
from app.forensics.base import (
    EvidenceContext,
    EvidenceExtractor,
    ExtractorOutput,
    ExtractorUnavailable,
    module_version,
)

log = get_logger(__name__)

SR = 16_000
CARD = "audioseal_detector_16bits"
# From audioseal/cards/audioseal_detector_16bits.yaml; AudioSeal caches it as sha1(path)[:24].
CHECKPOINT_URL = "https://huggingface.co/facebook/audioseal/resolve/main/detector_base.pth"
FRAME_S = 0.1  # span resolution of the timeline
MIN_SPAN_S = 0.5  # shorter blips are detector noise, not a watermark

_lock = threading.Lock()
_detector: Any = None


def cache_dir() -> Path:
    """Same lookup as ``audioseal.loader._get_cache_dir``, without creating anything."""
    import os  # noqa: PLC0415

    for env in ("AUDIOSEAL_CACHE_DIR", "XDG_CACHE_HOME"):
        if os.getenv(env):
            return Path(os.environ[env]) / "audioseal"
    return Path("~/.cache").expanduser().resolve() / "audioseal"


def cached_checkpoint() -> Path:
    # SHA-1 only reproduces AudioSeal's own cache file name; integrity is the SHA-256 pin below.
    return (
        cache_dir() / sha1(urlparse(CHECKPOINT_URL).path.encode(), usedforsecurity=False).hexdigest()[:24]
    )  # nosemgrep: insecure-hash-algorithm-sha1 - file name, not security


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def get_detector() -> Any:
    """Load the AudioSeal detector once per process (lock-guarded, like the registry)."""
    global _detector
    if _detector is None:
        with _lock:
            if _detector is None:
                ckpt = cached_checkpoint()
                if not ckpt.is_file():
                    raise ExtractorUnavailable("AudioSeal detector is not cached; run scripts.download_models")
                if settings.audioseal_detector_sha256 and file_sha256(ckpt) != settings.audioseal_detector_sha256:
                    log.error("audioseal_sha256_mismatch")
                    raise ExtractorUnavailable("AudioSeal detector failed the SHA-256 check")
                from audioseal import AudioSeal  # noqa: PLC0415

                detector = AudioSeal.load_detector(CARD)
                detector.eval()
                _detector = detector
    return _detector


def spans_from_probabilities(probs, threshold: float, sr: int = SR) -> list[dict[str, float]]:  # type: ignore[no-untyped-def]
    """Per-sample probabilities -> merged [start, end] spans in seconds (FRAME_S resolution)."""
    import numpy as np  # noqa: PLC0415

    hop = max(1, int(sr * FRAME_S))
    n = len(probs) // hop
    if n == 0:
        return []
    frames = np.asarray(probs[: n * hop], dtype=np.float32).reshape(n, hop).mean(axis=1) > threshold
    spans: list[dict[str, float]] = []
    start: int | None = None
    for i, on in enumerate([*frames.tolist(), False]):
        if on and start is None:
            start = i
        elif not on and start is not None:
            if (i - start) * FRAME_S >= MIN_SPAN_S:
                spans.append({"start": round(start * FRAME_S, 2), "end": round(i * FRAME_S, 2)})
            start = None
    return spans


def eager_mode() -> Any:
    """AudioSeal wraps some layers in ``torch.compile``, which needs a C++ toolchain the slim
    worker image doesn't have (and is pointless for one short clip). Force eager execution."""
    import contextlib  # noqa: PLC0415

    try:
        from audioseal.libs.moshi.utils.compile import no_compile  # noqa: PLC0415
    except ImportError:  # older/newer audioseal layouts: nothing is compiled there
        return contextlib.nullcontext()
    return no_compile()


def watermark_probabilities(wav) -> Any:  # type: ignore[no-untyped-def]
    """Per-sample watermark probability for a 16 kHz mono float waveform."""
    import torch  # noqa: PLC0415

    detector = get_detector()
    x = torch.as_tensor(wav, dtype=torch.float32).reshape(1, 1, -1)
    with torch.inference_mode(), eager_mode():
        result, _message = detector(x, sample_rate=SR)  # result: (1, 2, T); [:, 1] = watermarked
    return result[0, 1].cpu().numpy()


class AudioWatermarkExtractor(EvidenceExtractor):
    name = "watermark_audio"
    kind = "watermark"
    media_types = ("audio",)  # worker-fast only (memory budget, module docstring)
    requires = ("audioseal", "torch", "librosa")  # + ffmpeg for M4A, as everywhere in the workers

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        import numpy as np  # noqa: PLC0415

        from app.preprocessing.media import load_audio_16k  # noqa: PLC0415

        # Same decoder as the audio model: M4A/AAC goes through ffmpeg (libsndfile can't read AAC).
        wav = load_audio_16k(ctx.wav_path or ctx.path, duration=settings.audio_watermark_max_s)
        if wav.size < SR:  # under a second: nothing a watermark detector can say
            return ExtractorOutput()
        probs = watermark_probabilities(wav)
        threshold = settings.audio_watermark_threshold
        fraction = float(np.mean(probs > threshold))
        spans = spans_from_probabilities(probs, threshold)
        marked_s = round(sum(s["end"] - s["start"] for s in spans), 2)
        details = {
            "scheme": "audioseal_16bits",
            "fraction_marked": round(fraction, 3),
            "marked_seconds": marked_s,
            "scanned_seconds": round(wav.size / SR, 2),
            "threshold": threshold,
            "spans": spans,
        }
        version = module_version("audioseal")
        if fraction >= 0.5:
            ev = self.evidence(
                "This audio carries an AudioSeal watermark, which some AI voice tools add to what they generate.",
                "strong",
                "fake",
                details,
                version=version,
            )
        elif marked_s >= 1.0:
            ev = self.evidence(
                f"Part of this audio ({marked_s:g} s) carries an AudioSeal watermark (highlighted on the timeline).",
                "moderate",
                "fake",
                details,
                version=version,
            )
        else:
            ev = self.evidence(
                "No known audio watermark was found. Most voice generators don't add one, so this does not mean "
                "the audio is real.",
                "none",
                "neutral",
                details,
                version=version,
            )
        return ExtractorOutput(evidence=[ev], details={"watermark_audio": {"detected": ev.direction == "fake"}})
