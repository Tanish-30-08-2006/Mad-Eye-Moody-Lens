"""A2 invisible watermarks: SDXL image watermark + AudioSeal audio watermark.

The image tests also *document the fragility* the design doc warns about: a JPEG
re-save at q=60 or a 50 % resize removes the SDXL mark, so "no watermark" must never
be read as "real". AudioSeal tests need the pretrained weights in the AudioSeal cache
(``scripts.download_models``) and skip without them, like the real face-model tests.
"""

from __future__ import annotations

import importlib.util
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from app.core.config import settings
from app.forensics import watermark_audio
from app.forensics.base import EvidenceContext, ExtractorUnavailable
from tests.media_fixtures import jpeg_roundtrip, sdxl_watermarked, speechlike, texture

needs_imwatermark = pytest.mark.skipif(importlib.util.find_spec("imwatermark") is None, reason="no imwatermark")


def ctx_for(img: Image.Image) -> EvidenceContext:
    return EvidenceContext(path="unused", media_type="image", image=img)


# ----------------------------------------------------------------- SDXL image
def test_sdxl_message_is_pinned():
    """diffusers' WATERMARK_MESSAGE; if this changes, the SDXL decoder silently stops matching."""
    from app.forensics.watermark_image import SDXL_BITS

    assert "".join(map(str, SDXL_BITS)) == "101100111110110010010000011110111011000110011110"
    assert len(SDXL_BITS) == 48


@needs_imwatermark
def test_sdxl_watermark_matches_and_is_fragile():
    from app.forensics.watermark_image import ImageWatermarkExtractor

    ex = ImageWatermarkExtractor()
    original = texture()
    marked = sdxl_watermarked(original)

    hit = ex.run(ctx_for(marked)).evidence[0]
    assert (hit.strength, hit.direction) == ("strong", "fake")
    assert hit.details["matched"] is True and hit.details["hamming_distance"] <= settings.watermark_max_hamming

    for label, img in [
        ("clean", original),
        ("jpeg q60", jpeg_roundtrip(marked, 60)),
        ("resize 50%", marked.resize((256, 256), Image.BICUBIC)),
    ]:
        miss = ex.run(ctx_for(img)).evidence[0]
        assert (miss.strength, miss.direction) == ("none", "neutral"), label
        assert "does not mean" in miss.summary  # absence is never reassurance


@needs_imwatermark
def test_small_images_are_not_checked():
    from app.forensics.watermark_image import ImageWatermarkExtractor

    assert ImageWatermarkExtractor().run(ctx_for(texture(128))).evidence == []


# ---------------------------------------------------------------- AudioSeal
def _audioseal_ready() -> bool:
    return importlib.util.find_spec("audioseal") is not None and watermark_audio.cached_checkpoint().is_file()


needs_audioseal = pytest.mark.skipif(not _audioseal_ready(), reason="AudioSeal weights not cached")


def test_spans_merge_and_drop_blips():
    sr = 16_000
    probs = np.zeros(sr * 4, dtype=np.float32)
    probs[sr : 2 * sr] = 0.9  # 1 s span
    probs[3 * sr : 3 * sr + 1600] = 0.9  # 0.1 s blip: dropped
    assert watermark_audio.spans_from_probabilities(probs, 0.5) == [{"start": 1.0, "end": 2.0}]
    assert watermark_audio.spans_from_probabilities(np.zeros(10), 0.5) == []


def test_missing_weights_skip_instead_of_downloading(monkeypatch, tmp_path):
    monkeypatch.setenv("AUDIOSEAL_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(watermark_audio, "_detector", None)
    with pytest.raises(ExtractorUnavailable):
        watermark_audio.get_detector()


def test_sha256_mismatch_refuses_to_load(monkeypatch, tmp_path):
    fake = tmp_path / "audioseal" / watermark_audio.cached_checkpoint().name
    fake.parent.mkdir(parents=True)
    fake.write_bytes(b"not the real checkpoint")
    monkeypatch.setenv("AUDIOSEAL_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(watermark_audio, "_detector", None)
    monkeypatch.setattr(settings, "audioseal_detector_sha256", "0" * 64)
    with pytest.raises(ExtractorUnavailable, match="SHA-256"):
        watermark_audio.get_detector()
    assert watermark_audio._detector is None  # nothing half-loaded is served


@needs_audioseal
@pytest.mark.parametrize(
    ("variant", "expected"),
    [("clean", ("none", "neutral")), ("marked", ("strong", "fake")), ("tail", ("moderate", "fake"))],
)
def test_audioseal_detects_and_localises(tmp_path, variant, expected):
    import soundfile as sf

    from tests.media_fixtures import audioseal_marked

    sr = 16_000
    clean = speechlike(8.0)
    marked = audioseal_marked(clean)
    wav = {"clean": clean, "marked": marked, "tail": np.concatenate([clean[: 6 * sr], marked[6 * sr :]])}[variant]
    path = Path(tmp_path) / f"{variant}.wav"
    sf.write(path, wav, sr)

    out = watermark_audio.AudioWatermarkExtractor().run(EvidenceContext(path=str(path), media_type="audio"))
    ev = out.evidence[0]
    assert (ev.strength, ev.direction) == expected
    if variant == "tail":
        assert ev.details["spans"] and ev.details["spans"][0]["start"] == pytest.approx(6.0, abs=0.3)
    assert "message" not in ev.details  # the 16-bit payload is never kept
