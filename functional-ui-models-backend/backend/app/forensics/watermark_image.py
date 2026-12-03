"""A2. Invisible image watermark: the Stable Diffusion XL default (docs/features/01-detection.md).

``diffusers``' ``StableDiffusionXLWatermarker`` embeds a fixed 48-bit message with
``invisible-watermark``'s DWT-DCT method into every image an unmodified SDXL
pipeline produces (images smaller than 256 px are left unmarked). Decoding the
same 48 bits back, within ``MML_WATERMARK_MAX_HAMMING`` differing bits, is strong
and explainable evidence: "this image carries the SDXL watermark".

The watermark is fragile: a JPEG re-save, a resize or a crop usually removes it
(``tests/test_watermark.py`` pins this down). So a missing watermark is reported as
``strength="none"``, ``direction="neutral"``, never as a sign the image is real.

Only the Hamming distance and match flag leave the worker; the decoded bits of a
non-matching image are noise and are not kept.
"""

from __future__ import annotations

from app.core.config import settings
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput, module_version

# diffusers/pipelines/stable_diffusion_xl/watermark.py: WATERMARK_MESSAGE (pinned by a test).
SDXL_MESSAGE = 0b101100111110110010010000011110111011000110011110
SDXL_BITS: tuple[int, ...] = tuple(int(b) for b in bin(SDXL_MESSAGE)[2:])
MIN_SIDE = 256  # the SDXL watermarker skips smaller images, so there is nothing to decode


def decode_bits(image, length: int = len(SDXL_BITS)) -> list[int]:  # type: ignore[no-untyped-def]
    """Decode ``length`` DWT-DCT bits from an RGB PIL image (BGR order, as the encoder used)."""
    import numpy as np  # noqa: PLC0415
    from imwatermark import WatermarkDecoder  # noqa: PLC0415

    bgr = np.ascontiguousarray(np.asarray(image.convert("RGB"), dtype=np.uint8)[:, :, ::-1])
    decoder = WatermarkDecoder("bits", length)
    return [int(bool(b)) for b in decoder.decode(bgr, "dwtDct")]


def hamming(a: tuple[int, ...] | list[int], b: tuple[int, ...] | list[int]) -> int:
    return sum(x != y for x, y in zip(a, b, strict=True))


class ImageWatermarkExtractor(EvidenceExtractor):
    name = "watermark_image"
    kind = "watermark"
    media_types = ("image",)
    requires = ("imwatermark", "numpy")
    needs_image = True

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        if ctx.image is None:  # not an assert: asserts vanish under python -O
            return ExtractorOutput()
        version = module_version("imwatermark")
        width, height = ctx.image.size
        if min(width, height) < MIN_SIDE:
            return ExtractorOutput()  # SDXL never marks images this small: no finding either way
        distance = hamming(decode_bits(ctx.image), SDXL_BITS)
        matched = distance <= settings.watermark_max_hamming
        details = {
            "scheme": "sdxl_dwtdct",
            "bits": len(SDXL_BITS),
            "hamming_distance": distance,
            "max_hamming": settings.watermark_max_hamming,
            "matched": matched,
        }
        if matched:
            ev = self.evidence(
                "This image carries the invisible watermark that Stable Diffusion XL adds to what it generates.",
                "strong",
                "fake",
                details,
                version=version,
            )
        else:
            ev = self.evidence(
                "No known image watermark was found. Resizing or re-saving removes them, so this does not mean "
                "the image is real.",
                "none",
                "neutral",
                details,
                version=version,
            )
        return ExtractorOutput(evidence=[ev], details={"watermark_image": {"matched": matched}})
