"""Safe upload handling (design doc Sections 5 and 8).

Order of checks, cheapest first:

1. Stream to a temp file in 1 MB chunks; abort with 413 the moment the
   per-type limit is passed (a 5 GB upload never fills the disk).
2. Sniff the magic bytes; the file name and browser MIME type are ignored (415).
3. Deep-check the container: Pillow ``verify()`` with a pixel cap for images,
   ``ffprobe`` for audio/video (streams present, duration and resolution caps) (422).

The validated file is then moved into storage under a random key.

D2: the SHA-256 is computed during the same streaming pass (no second
read) and used only for the result cache, through an HMAC (``services/cache.py``).
"""

from __future__ import annotations

import hashlib
import os
import uuid
from dataclasses import dataclass

import filetype
from fastapi import UploadFile
from PIL import Image

from app.core import tracing
from app.core.config import settings
from app.core.errors import AnalysisError, FileTooLarge, UnsupportedFormat
from app.preprocessing.media import probe

CHUNK = 1024 * 1024

# Decompression-bomb guard for every Pillow decode in this process, set once at
# import (never per request: it is process-global). deep_validate() also checks
# width x height explicitly against the current setting before verify().
Image.MAX_IMAGE_PIXELS = settings.max_image_pixels

# Mirrors frontend/src/config/models.ts (accept lists) – keep them in step.
ALLOWED: dict[str, set[str]] = {
    "image": {"image/jpeg", "image/png", "image/webp"},
    "audio": {
        "audio/x-wav",
        "audio/wav",
        "audio/mpeg",
        "audio/x-flac",
        "audio/flac",
        "audio/ogg",
        "audio/mp4",
        "audio/x-m4a",
        "video/mp4",  # .m4a sniffs as MP4
    },
    "video": {"video/mp4", "video/quicktime", "video/webm", "video/x-matroska", "video/x-msvideo"},
}


@dataclass(frozen=True)
class SavedUpload:
    path: str
    kind: str
    mime: str
    size: int
    # Hex SHA-256 of the bytes (D2 cache). Optional: callers that build a SavedUpload
    # themselves (the Reddit host brain) leave it None and dispatch hashes the file.
    sha256: str | None = None


async def save_upload(file: UploadFile, kind: str) -> SavedUpload:
    """Stream, size-limit, sniff and deep-validate an upload; return its temp path."""
    with tracing.span("upload.validate", **{"mml.media_type": kind}):
        return await _save_upload(file, kind)


async def _save_upload(file: UploadFile, kind: str) -> SavedUpload:
    max_mb = settings.max_mb(kind)
    path, size, sha256 = await _spool(file, max_mb)
    return validate_saved(path, size, sha256, kind)


async def save_upload_any(file: UploadFile) -> SavedUpload:
    """E4 batch item: the kind comes from the bytes, then the same checks as a single upload.

    Streamed under the largest per-kind cap; the kind's own cap is applied once it is known.
    """
    with tracing.span("upload.validate", **{"mml.media_type": "any"}):
        path, size, sha256 = await _spool(file, max(settings.max_mb(k) for k in ALLOWED))
        return validate_saved(path, size, sha256, None)


async def _spool(file: UploadFile, max_mb: int) -> tuple[str, int, str]:
    """Stream to a temp file in 1 MB chunks; 413 the moment ``max_mb`` is passed."""
    os.makedirs(settings.tmp_dir, exist_ok=True)
    path = os.path.join(settings.tmp_dir, uuid.uuid4().hex)
    limit, size = max_mb * CHUNK, 0
    digest = hashlib.sha256()
    try:
        with open(path, "wb") as out:
            while chunk := await file.read(CHUNK):
                size += len(chunk)
                if size > limit:
                    raise FileTooLarge(max_mb)
                digest.update(chunk)
                out.write(chunk)
    except BaseException:
        if os.path.exists(path):
            os.remove(path)
        raise
    return path, size, digest.hexdigest()


async def peek_kind(file: UploadFile) -> str | None:
    """The kind an upload will most likely be, from its first bytes; the stream is rewound.

    Cheap (no copy), so a batch can charge rate limits and check queues before any disk
    work. ``validate_saved`` repeats the sniff on the full file and is the authority.
    """
    head = await file.read(262)  # filetype reads at most 262 bytes
    await file.seek(0)
    guess = filetype.guess(head) if head else None
    return kind_for_mime(guess.mime) if guess else None


def kind_for_mime(mime: str) -> str | None:
    """Media kind for a sniffed MIME type. ``video/mp4`` is video: an .m4a sniffs as ``audio/mp4``."""
    for kind in ("image", "video", "audio"):
        if mime in ALLOWED[kind]:
            return kind
    return None


def validate_saved(path: str, size: int, sha256: str, kind: str | None) -> SavedUpload:
    """Checks 2 and 3 on a file already on disk: magic bytes (415), then the deep check (422).

    ``kind=None`` (batch items, fetched links) takes the kind from the bytes and then applies
    that kind's size cap (413). The file is removed on any refusal.
    """
    try:
        if size == 0:
            raise AnalysisError(f"The {kind or 'uploaded'} file is empty.", 422)
        guess = filetype.guess(path)
        mime = guess.mime if guess else ""
        if kind is None:
            kind = kind_for_mime(mime)
            if kind is None:
                raise AnalysisError("Unsupported file format. Use an image, audio or video file.", 415)
            if size > settings.max_mb(kind) * CHUNK:
                raise FileTooLarge(settings.max_mb(kind))
        if mime not in ALLOWED[kind]:
            raise UnsupportedFormat(kind)

        deep_validate(path, kind, size)
        return SavedUpload(path=path, kind=kind, mime=mime, size=size, sha256=sha256)
    except BaseException:
        if os.path.exists(path):
            os.remove(path)
        raise


def file_sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(CHUNK), b""):
            h.update(chunk)
    return h.hexdigest()


def deep_validate(path: str, kind: str, size: int | None = None) -> None:
    """Reject files that sniff correctly but are malformed or abusive."""
    if kind == "image":
        try:
            with Image.open(path) as im:
                if im.width * im.height > settings.max_image_pixels:
                    raise AnalysisError("Image resolution is too large.", 422)
                _check_compression_ratio(im, size or os.path.getsize(path))
                im.verify()  # structural check without decoding all pixels
        except AnalysisError:
            raise
        except Exception as exc:  # noqa: BLE001 – Pillow raises many types
            raise AnalysisError("Could not decode the image.", 422) from exc
        return

    info = probe(path)
    if info is None:
        raise AnalysisError(f"Could not decode the {kind} file.", 422)
    if kind == "audio":
        if not info.has_audio:
            raise AnalysisError("The file has no audio stream.", 422)
        if info.duration_s is not None and info.duration_s > settings.max_audio_s:
            raise AnalysisError(f"Audio is longer than {int(settings.max_audio_s // 60)} minutes.", 422)
    elif kind == "video":
        if not info.has_video:
            raise AnalysisError("The file has no video stream.", 422)
        if info.duration_s is not None and info.duration_s > settings.max_video_s:
            raise AnalysisError(f"Video is longer than {int(settings.max_video_s // 60)} minutes.", 422)
        if _too_large(info.width, info.height):
            raise AnalysisError("Video resolution above 4K is not supported.", 422)
        if info.fps and info.fps > settings.max_video_fps:
            raise AnalysisError(f"Video frame rate above {settings.max_video_fps:g} fps is not supported.", 422)


def _too_large(width: int | None, height: int | None) -> bool:
    """Above 4K in either orientation (portrait phone video is 2160 x 3840, not "above 4K")."""
    sides = sorted(v for v in (width, height) if v)
    if not sides:
        return False
    if len(sides) == 1:  # only one dimension reported: hold it to the long-side limit
        return sides[0] > settings.max_video_long_side
    return sides[0] > settings.max_video_height or sides[1] > settings.max_video_long_side


def _check_compression_ratio(im: Image.Image, size: int) -> None:
    """E8 decompression-bomb guard, from the header only (nothing is decoded yet).

    The pixel cap bounds memory; this refuses the remaining trick, a tiny file that
    expands to a huge decode (a few KB of 1-bit or palette PNG holding 30 megapixels),
    which costs every model and extractor full CPU time. The decoded size is counted as
    RGB because the pipeline converts every image to RGB. Below MML_BOMB_MIN_RAW_MB
    nothing is refused.
    """
    raw = im.width * im.height * max(3, len(im.getbands()))
    if raw < settings.bomb_min_raw_mb * 1024 * 1024:
        return
    if raw / max(size, 1) > settings.max_decompression_ratio:
        raise AnalysisError("The image is compressed in an unusual way and can't be checked safely.", 422)
