"""Kind detection by magic bytes (mml_sdk.media), mirroring the server's ALLOWED lists."""

from __future__ import annotations

import pytest

from mml_sdk.media import UnsupportedFile, detect_kind, sniff


@pytest.mark.parametrize(
    ("head", "kind"),
    [
        (b"\xff\xd8\xff\xe0\x00\x10JFIF", "image"),
        (b"\x89PNG\r\n\x1a\n\x00\x00", "image"),
        (b"RIFF\x00\x00\x00\x00WEBPVP8 ", "image"),
        (b"RIFF\x00\x00\x00\x00WAVEfmt ", "audio"),
        (b"ID3\x04\x00", "audio"),
        (b"\xff\xfb\x90\x64", "audio"),  # MPEG-1 layer III frame, no ID3 tag
        (b"fLaC\x00\x00", "audio"),
        (b"OggS\x00\x02", "audio"),
        (b"\x00\x00\x00\x20ftypM4A \x00\x00", "audio"),
        (b"\x00\x00\x00\x18ftypmp42\x00\x00", "video"),
        (b"\x00\x00\x00\x14ftypqt  \x00\x00", "video"),
        (b"\x1a\x45\xdf\xa3\x01\x00", "video"),
        (b"RIFF\x00\x00\x00\x00AVI LIST", "video"),
    ],
)
def test_supported_formats(head, kind):
    assert sniff(head) == kind


@pytest.mark.parametrize(
    "head",
    [b"", b"GIF89a", b"%PDF-1.7", b"RIFF\x00\x00\x00\x00XXXX", b"\xff\xe1\x00", b"plain text"],
)
def test_unsupported_formats(head):
    assert sniff(head) is None


def test_detect_kind_ignores_the_extension(tmp_path):
    renamed = tmp_path / "holiday.mp3"
    renamed.write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64)
    assert detect_kind(renamed) == "image"
    (tmp_path / "notes.txt").write_text("hello")
    with pytest.raises(UnsupportedFile, match="notes.txt is not a supported"):
        detect_kind(tmp_path / "notes.txt")
