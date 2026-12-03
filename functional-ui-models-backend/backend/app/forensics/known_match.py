"""E5. Known-fake matching with PDQ perceptual hashes (docs/features/05-platform.md).

Fakes go viral as near-duplicates: re-crops, re-encodes, screenshots. A classifier may score
each copy differently; a perceptual hash catches the 2nd to 10,000th copy of media an operator has
already **confirmed** as manipulated.

* Images: one PDQ hash (256 bits) of the decoded RGB image.
* Videos (vPDQ-style): a PDQ hash per evenly sampled frame; a video matches an entry when at
  least ``MML_KNOWN_MATCH_VIDEO_MIN_FRAMES`` of its frames are within the threshold of that
  entry's hashes. Image entries can match video frames and vice versa (a still of a viral
  video, a slideshow of a fake photo).
* Match: Hamming distance <= ``MML_KNOWN_MATCH_THRESHOLD`` (31 of 256, PDQ's usual value).
  Evidence ``known_match`` / strong / fake, which ``MML_EVIDENCE_POLICY=provenance_override``
  may turn into the verdict. No match is reported as neutral: absence proves nothing.
* PDQ's quality score below ``MML_KNOWN_MATCH_MIN_QUALITY`` (flat, featureless media) means the
  hash is unreliable: reported as "too little detail", never as a match.

Privacy: the upload's hash lives in memory for the comparison and is then discarded. It is
never stored, logged or returned. Only confirmed fakes have stored hashes.

The hex format and Hamming distance live in ``app.services.known_fakes`` (the API imports
those for the command-line script; it must never import an extractor).
"""

from __future__ import annotations

from typing import Any

import numpy as np

from app.core.config import settings
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput, module_version
from app.services.known_fakes import bits_to_hex, hamming, hex_to_bytes


# ------------------------------------------------------------------ hashing (workers)
def pdq(rgb: Any) -> tuple[str, int]:
    """(hex hash, PDQ quality 0-100) of an RGB image (PIL or HxWx3 uint8 array)."""
    import pdqhash  # noqa: PLC0415 - worker-only optional dependency

    arr = np.ascontiguousarray(np.asarray(rgb.convert("RGB") if hasattr(rgb, "convert") else rgb, dtype=np.uint8))
    bits, quality = pdqhash.compute(arr)
    return bits_to_hex(bits), int(quality)


def video_frame_hashes(path: str, n_frames: int | None = None) -> list[tuple[str, int]]:
    """PDQ of evenly sampled frames (OpenCV, already in every worker image)."""
    import cv2  # noqa: PLC0415

    n = n_frames or settings.known_match_video_frames
    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        return []
    try:
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if total <= 0:
            return []
        out = []
        for i in np.linspace(0, total - 1, num=min(n, total), dtype=int):
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(i))
            ok, bgr = cap.read()
            if ok:
                out.append(pdq(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)))
        return out
    finally:
        cap.release()


def hashes_for_entry(path: str, media_type: str, image: Any = None) -> list[str]:
    """What a confirmed file stores: reliable, distinct hashes only (near-identical frames dropped)."""
    found = [pdq(image)] if media_type == "image" else video_frame_hashes(path)
    kept: list[str] = []
    for value, quality in found:
        if quality < settings.known_match_min_quality:
            continue
        packed = hex_to_bytes(value)
        if kept and hamming(packed, np.stack([hex_to_bytes(k) for k in kept])).min() <= 8:
            continue  # a still scene: one hash per distinct shot is enough
        kept.append(value)
        if len(kept) >= settings.known_fakes_max_hashes:
            break
    return kept


# ------------------------------------------------------------------ extractor
class KnownMatchExtractor(EvidenceExtractor):
    name = "known_match"
    kind = "known_match"
    media_types = ("image", "video")
    requires = ("pdqhash",)

    def applies(self, ctx: EvidenceContext) -> bool:
        return super().applies(ctx) and (ctx.media_type == "video" or ctx.image is not None)

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        from app.services.known_fakes import get_index  # noqa: PLC0415 - DB access: workers only

        index = get_index()
        if index.empty:
            return ExtractorOutput()  # no list configured: nothing to say, not even "no match"
        version = module_version("pdqhash")
        if ctx.media_type == "image":
            value, quality = pdq(ctx.image)
            if quality < settings.known_match_min_quality:
                return ExtractorOutput(evidence=[self._low_detail(version)])
            distance, entry = index.nearest(hex_to_bytes(value))
            if entry is not None and distance <= settings.known_match_threshold:
                return ExtractorOutput(evidence=[self._match(entry, version, distance=distance)])
            return ExtractorOutput(evidence=[self._no_match(index, version)])

        frames = [(v, q) for v, q in video_frame_hashes(ctx.path) if q >= settings.known_match_min_quality]
        if not frames:
            return ExtractorOutput(evidence=[self._low_detail(version)])
        need = min(settings.known_match_video_min_frames, len(frames))
        entry, matched = index.best_entry([hex_to_bytes(v) for v, _ in frames], settings.known_match_threshold)
        if entry is not None and matched >= need:
            return ExtractorOutput(
                evidence=[self._match(entry, version, frames_matched=matched, frames_hashed=len(frames))]
            )
        return ExtractorOutput(evidence=[self._no_match(index, version)])

    # ------------------------------------------------------------------ findings
    def _match(self, entry: Any, version: str | None, **details: Any) -> Any:
        summary = (
            "Frames of this video match media previously confirmed as manipulated."
            if "frames_matched" in details
            else "This image matches media previously confirmed as manipulated."
        )
        return self.evidence(
            summary,
            "strong",
            "fake",
            details={
                **details,
                "threshold": settings.known_match_threshold,
                "known_fake": entry.id[:8],
                "label": entry.label,
                "confirmed_on": entry.created_day,
            },
            version=version,
        )

    def _no_match(self, index: Any, version: str | None) -> Any:
        return self.evidence(
            f"No match among {index.entries} media confirmed as manipulated (this proves nothing on its own).",
            "none",
            "neutral",
            details={"known_fakes": index.entries},
            version=version,
        )

    def _low_detail(self, version: str | None) -> Any:
        return self.evidence(
            "Too little detail to compare with known fakes.", "none", "neutral", details={}, version=version
        )
