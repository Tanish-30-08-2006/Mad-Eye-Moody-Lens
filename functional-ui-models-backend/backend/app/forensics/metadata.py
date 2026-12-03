"""A4. Image metadata forensics (docs/features/01-detection.md).

**Privacy-critical.** CLAUDE.md forbids storing or logging EXIF. This extractor
reads it in worker memory only and returns *derived* facts: booleans, a tool name
from a fixed list, a category. Never: the raw tags, prompts, GPS, timestamps, serial
numbers, owner/artist names or the embedded thumbnail.

Signals and strengths:

* generation parameters in PNG text chunks (SD WebUI ``parameters``, ComfyUI
  ``prompt``/``workflow``, InvokeAI): **strong** fake. Rarely added by hand.
* IPTC/XMP ``DigitalSourceType`` = trainedAlgorithmicMedia: **strong** fake.
* a known AI generator in Software / CreatorTool / comment: **moderate** fake.
* an AI-assisted editor: **weak** fake; a conventional editor: **weak** neutral.
* camera make + model present: **weak** real (trivially copied or forged).
* DateTimeOriginal later than DateTime, or an EXIF thumbnail that doesn't match the
  image: **weak** fake (edited after capture).
"""

from __future__ import annotations

import re
import struct
from dataclasses import dataclass, field
from datetime import datetime
from typing import TYPE_CHECKING, Any

from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput
from app.forensics.known_tools import match_software, png_generation_tool
from app.schemas import Evidence

if TYPE_CHECKING:  # pragma: no cover
    from PIL.Image import Image

# EXIF tag ids (TIFF 6.0 / EXIF 2.3)
TAG_MAKE, TAG_MODEL, TAG_SOFTWARE, TAG_DATETIME = 271, 272, 305, 306
TAG_EXIF_IFD = 0x8769
TAG_DATETIME_ORIGINAL = 36867
TAG_THUMB_OFFSET, TAG_THUMB_LENGTH = 513, 514
EXIF_DATE = "%Y:%m:%d %H:%M:%S"

AI_SOURCE_RX = re.compile(rb"(trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia)")
CREATOR_TOOL_RX = re.compile(rb"CreatorTool(?:>|=\")([^<\"]{1,200})")
MAX_THUMBNAIL_BYTES = 256 * 1024


@dataclass
class MetadataFacts:
    exif_present: bool = False
    camera_present: bool = False
    software: str | None = None  # raw string: used for matching, never returned
    creator_tool: str | None = None  # likewise
    comment: str | None = None  # likewise
    png_keys: set[str] = field(default_factory=set)
    iptc_ai_source: bool = False
    datetime_original: datetime | None = None
    datetime_modified: datetime | None = None
    thumbnail: bytes | None = None


def _parse_date(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        return datetime.strptime(value.strip("\x00 ").strip(), EXIF_DATE)
    except ValueError:
        return None


def exif_thumbnail(raw_exif: bytes) -> bytes | None:
    """JPEG thumbnail from IFD1 of a raw EXIF block (``Exif\\0\\0`` + TIFF), bounds-checked.

    Pillow exposes IFD1 tags inconsistently across versions, so the 2 offsets are read
    directly. Every offset is validated: a hostile file can at worst yield ``None``.
    """
    data = raw_exif[6:] if raw_exif.startswith(b"Exif\x00\x00") else raw_exif
    if len(data) < 8:
        return None
    order = {b"II": "<", b"MM": ">"}.get(data[:2])
    if order is None:
        return None

    def u16(off: int) -> int | None:
        return struct.unpack_from(order + "H", data, off)[0] if 0 <= off <= len(data) - 2 else None

    def u32(off: int) -> int | None:
        return struct.unpack_from(order + "I", data, off)[0] if 0 <= off <= len(data) - 4 else None

    if u16(2) != 42:
        return None
    ifd0 = u32(4)
    if ifd0 is None:
        return None
    count0 = u16(ifd0)
    if count0 is None or count0 > 512:
        return None
    ifd1 = u32(ifd0 + 2 + 12 * count0)
    if not ifd1:
        return None
    count1 = u16(ifd1)
    if count1 is None or count1 > 512:
        return None
    offset = length = None
    for i in range(count1):
        entry = ifd1 + 2 + 12 * i
        tag = u16(entry)
        if tag in (TAG_THUMB_OFFSET, TAG_THUMB_LENGTH):
            value = u32(entry + 8)
            if tag == TAG_THUMB_OFFSET:
                offset = value
            else:
                length = value
    if offset is None or not length or length > MAX_THUMBNAIL_BYTES or offset + length > len(data):
        return None
    thumb = data[offset : offset + length]
    return thumb if thumb.startswith(b"\xff\xd8") else None


def read_facts(path: str) -> MetadataFacts:
    from PIL import Image  # noqa: PLC0415

    facts = MetadataFacts()
    with Image.open(path) as img:
        info = dict(img.info)
        exif = img.getexif()
        if exif:
            facts.exif_present = True
            facts.camera_present = bool(exif.get(TAG_MAKE)) and bool(exif.get(TAG_MODEL))
            sw = exif.get(TAG_SOFTWARE)
            facts.software = str(sw) if sw else None
            facts.datetime_modified = _parse_date(exif.get(TAG_DATETIME))
            try:
                sub = exif.get_ifd(TAG_EXIF_IFD)
            except (KeyError, ValueError, TypeError):
                sub = {}
            facts.datetime_original = _parse_date(sub.get(TAG_DATETIME_ORIGINAL))
        raw_exif = info.get("exif")
        if isinstance(raw_exif, bytes | bytearray):
            facts.thumbnail = exif_thumbnail(bytes(raw_exif))

    # PNG tEXt/iTXt/zTXt chunks and JPEG comments end up in img.info.
    text_keys = {k for k, v in info.items() if isinstance(k, str) and isinstance(v, str)}
    facts.png_keys = text_keys - {"dpi", "gamma", "transparency", "aspect"}
    comment = info.get("comment") or info.get("Comment") or info.get("Description")
    if isinstance(comment, bytes):
        comment = comment.decode("utf-8", "replace")
    facts.comment = comment if isinstance(comment, str) else None
    if not facts.software and isinstance(info.get("Software"), str):
        facts.software = info["Software"]

    xmp = info.get("xmp") or info.get("XML:com.adobe.xmp")
    if isinstance(xmp, str):
        xmp = xmp.encode("utf-8", "replace")
    if isinstance(xmp, bytes):
        facts.iptc_ai_source = bool(AI_SOURCE_RX.search(xmp))
        m = CREATOR_TOOL_RX.search(xmp)
        if m:
            facts.creator_tool = m.group(1).decode("utf-8", "replace")
    return facts


def thumbnail_mismatch(thumb: bytes, image: Image, threshold: float = 0.25) -> bool | None:
    """True when the EXIF thumbnail no longer shows the main image (edited after capture).

    Compares aspect ratio, then a normalised greyscale difference at thumbnail size.
    """
    import io  # noqa: PLC0415

    import numpy as np  # noqa: PLC0415
    from PIL import Image as PILImage  # noqa: PLC0415

    try:
        with PILImage.open(io.BytesIO(thumb)) as t:
            small = t.convert("L")
            small.load()
    except Exception:  # noqa: BLE001 - a broken thumbnail is simply not evidence
        return None
    tw, th = small.size
    if tw < 8 or th < 8:
        return None
    w, h = image.size
    if abs((tw / th) - (w / h)) / (w / h) > 0.05:
        return True
    a = np.asarray(small, dtype=np.float32)
    b = np.asarray(image.convert("L").resize((tw, th)), dtype=np.float32)
    a = (a - a.mean()) / (a.std() + 1e-6)
    b = (b - b.mean()) / (b.std() + 1e-6)
    return float(np.mean(np.abs(a - b))) / 2.0 > threshold


class MetadataExtractor(EvidenceExtractor):
    name = "metadata"
    kind = "metadata"
    media_types = ("image",)
    requires = ("PIL",)

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        facts = read_facts(ctx.path)
        evidence: list[Evidence] = []
        flags: dict[str, Any] = {
            "exif_present": facts.exif_present,
            "camera_present": facts.camera_present,
            "generation_parameters": None,
            "iptc_ai_source": facts.iptc_ai_source,
            "tool": None,
            "tool_category": None,
            "timestamps_consistent": None,
            "thumbnail_mismatch": None,
        }

        gen_tool = png_generation_tool(facts.png_keys)
        if gen_tool:
            flags["generation_parameters"] = gen_tool
            evidence.append(
                self.evidence(
                    f"The file contains image-generation settings written by {gen_tool}.",
                    "strong",
                    "fake",
                    {"tool": gen_tool},
                )
            )
        if facts.iptc_ai_source:
            evidence.append(
                self.evidence(
                    "The file's metadata labels it as created by generative AI (IPTC digital source type).",
                    "strong",
                    "fake",
                    {"field": "DigitalSourceType"},
                )
            )

        match = None
        for text in (facts.software, facts.creator_tool, facts.comment):
            match = match_software(text)
            if match:
                break
        if match:
            flags["tool"], flags["tool_category"] = match.tool, match.category
            if match.category == "generator":
                evidence.append(
                    self.evidence(
                        f"The metadata names an AI image generator: {match.tool}.",
                        "moderate",
                        "fake",
                        {"tool": match.tool, "category": match.category},
                    )
                )
            elif match.category == "ai_editor":
                evidence.append(
                    self.evidence(
                        f"The metadata names an AI-assisted editing app: {match.tool}.",
                        "weak",
                        "fake",
                        {"tool": match.tool, "category": match.category},
                    )
                )
            elif match.category == "editor":
                evidence.append(
                    self.evidence(
                        f"The image was saved by an editing app ({match.tool}). Editing is common and is not "
                        "a sign of AI on its own.",
                        "weak",
                        "neutral",
                        {"tool": match.tool, "category": match.category},
                    )
                )

        if facts.datetime_original and facts.datetime_modified:
            consistent = facts.datetime_original <= facts.datetime_modified
            flags["timestamps_consistent"] = consistent
            if not consistent:
                evidence.append(
                    self.evidence(
                        "The capture date is later than the last-modified date, which a camera doesn't produce.",
                        "weak",
                        "fake",
                        {"check": "timestamps"},
                    )
                )

        if facts.thumbnail and ctx.image is not None:
            mismatch = thumbnail_mismatch(facts.thumbnail, ctx.image)
            flags["thumbnail_mismatch"] = mismatch
            if mismatch:
                evidence.append(
                    self.evidence(
                        "The small preview stored inside the file shows a different picture: the image was "
                        "changed after it was taken.",
                        "weak",
                        "fake",
                        {"check": "exif_thumbnail"},
                    )
                )

        if facts.camera_present and not any(e.direction == "fake" for e in evidence):
            evidence.append(
                self.evidence(
                    "Camera make and model are recorded. This is easy to copy, so it is only a weak hint.",
                    "weak",
                    "real",
                    {"check": "camera"},
                )
            )
        if not evidence:
            evidence.append(
                self.evidence(
                    "No identifying metadata. That's normal after uploading to most apps and says nothing either way.",
                    "none",
                    "neutral",
                    {"exif_present": facts.exif_present},
                )
            )
        return ExtractorOutput(evidence=evidence, details={"metadata": flags})
