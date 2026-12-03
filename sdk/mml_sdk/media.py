"""Choose the endpoint for a local file from its first bytes.

The server ignores file names and MIME types and sniffs magic bytes itself
(``app/core/uploads.py``), so the SDK does the same: a renamed file goes to the right
endpoint, and the user's file name is never needed. The sets below mirror the server's
``ALLOWED`` lists; the server stays the authority (415 for anything else).
"""

from __future__ import annotations

from pathlib import Path
from typing import Literal

Kind = Literal["image", "audio", "video"]
KINDS: tuple[Kind, ...] = ("image", "audio", "video")
SNIFF_BYTES = 64

# ISO base media brands that hold audio only (.m4a / .m4b); every other ftyp is video.
_AUDIO_BRANDS = {b"M4A ", b"M4B ", b"M4P "}
_RIFF: dict[bytes, Kind] = {b"WEBP": "image", b"WAVE": "audio", b"AVI ": "video"}


class UnsupportedFile(ValueError):
    """The file is not an image, audio or video format the server accepts."""


def sniff(head: bytes) -> Kind | None:
    """Kind for the first bytes of a file, or None when the format is not supported."""
    if head.startswith(b"\xff\xd8\xff") or head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image"
    if head[:4] == b"RIFF":
        return _RIFF.get(head[8:12])
    if head[4:8] == b"ftyp":
        return "audio" if head[8:12] in _AUDIO_BRANDS else "video"
    if head.startswith((b"fLaC", b"OggS", b"ID3")) or _mp3_frame(head):
        return "audio"
    if head.startswith(b"\x1a\x45\xdf\xa3"):  # Matroska / WebM
        return "video"
    return None


def _mp3_frame(head: bytes) -> bool:
    """An MPEG audio frame header without an ID3 tag: 11 sync bits, then a valid layer."""
    return len(head) >= 2 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0 and (head[1] & 0x06) != 0


def detect_kind(path: str | Path) -> Kind:
    with open(path, "rb") as fh:
        kind = sniff(fh.read(SNIFF_BYTES))
    if kind is None:
        raise UnsupportedFile(f"{Path(path).name} is not a supported image, audio or video file.")
    return kind
