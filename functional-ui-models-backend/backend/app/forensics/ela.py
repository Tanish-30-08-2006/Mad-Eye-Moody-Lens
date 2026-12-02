"""A3. Error Level Analysis (docs/features/01-detection.md).

Re-save the image as JPEG at a known quality (``MML_ELA_QUALITY``, default 90) and
measure how much each block changes. Regions that went through a different
compression history (a pasted patch, a regenerated area) re-compress differently
from the rest.

Flat regions (sky, walls) always show low error, and would make any textured area
look "inconsistent". So the ratio is computed over **textured cells only**
(luminance std >= ``TEXTURE_MIN``), and needs a quarter of the cells to be textured.

Output: a ``grid x grid`` layer of mean error per cell (normalised to [0, 1]) and
evidence that is ``weak`` when max/median exceeds ``MML_ELA_RATIO_THRESHOLD``,
otherwise ``none``. ELA is an indicator for a human, not a probability.
"""

from __future__ import annotations

import io

from app.core.config import settings
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput
from app.forensics.grids import block_reduce, centre_crop, hotspot, inconsistency, normalise, to_values
from app.schemas import ForensicLayer

TEXTURE_MIN = 2.0
MIN_TEXTURED_FRACTION = 0.25


def ela_maps(image, quality: int, grid: int):  # type: ignore[no-untyped-def]
    """Return (error grid, texture grid) for an RGB PIL image."""
    import numpy as np  # noqa: PLC0415
    from PIL import Image  # noqa: PLC0415

    rgb = np.asarray(image.convert("RGB"), dtype=np.uint8)
    rgb = centre_crop(rgb, settings.forensics_max_side)
    original = Image.fromarray(rgb)
    buf = io.BytesIO()
    original.save(buf, format="JPEG", quality=quality)
    buf.seek(0)
    with Image.open(buf) as resaved_img:
        resaved = np.asarray(resaved_img.convert("RGB"), dtype=np.float32)
    diff = np.abs(rgb.astype(np.float32) - resaved).mean(axis=2)
    luma = rgb.astype(np.float32) @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    return block_reduce(diff, grid, "mean"), block_reduce(luma, grid, "std")


def textured_ratio(errors, texture) -> tuple[float, float]:  # type: ignore[no-untyped-def]
    """(max/median error over textured cells, fraction of cells that are textured)."""
    mask = texture >= TEXTURE_MIN
    fraction = float(mask.mean()) if mask.size else 0.0
    if fraction < MIN_TEXTURED_FRACTION:
        return 0.0, fraction
    return inconsistency(errors[mask]), fraction


class ElaExtractor(EvidenceExtractor):
    name = "ela"
    kind = "ela"
    media_types = ("image",)
    requires = ("numpy", "PIL")
    needs_image = True

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        if ctx.image is None:  # not an assert: asserts vanish under python -O
            return ExtractorOutput()
        errors, texture = ela_maps(ctx.image, settings.ela_quality, settings.forensics_grid)
        ratio, fraction = textured_ratio(errors, texture)
        layer_grid = normalise(errors)
        rows, cols = layer_grid.shape
        layer = ForensicLayer(
            name="Error level analysis",
            kind="ela",
            rows=rows,
            cols=cols,
            values=to_values(layer_grid),
            description=f"How much each area changes when re-saved as JPEG at quality {settings.ela_quality}. "
            "An area that stands out from similar textures went through a different save history.",
        )
        details = {
            "ratio": round(ratio, 2),
            "textured_fraction": round(fraction, 2),
            "threshold": settings.ela_ratio_threshold,
            "quality": settings.ela_quality,
            "hotspot": hotspot(layer_grid),
        }
        if fraction < MIN_TEXTURED_FRACTION:
            ev = self.evidence(
                "Error level analysis was inconclusive: the image is mostly flat colour.",
                "none",
                "neutral",
                details,
            )
        elif ratio >= settings.ela_ratio_threshold:
            ev = self.evidence(
                "One area re-compresses differently from the rest of the image (highlighted). It may have been "
                "pasted in or regenerated; check it by eye.",
                "weak",
                "fake",
                details,
            )
        else:
            ev = self.evidence(
                "Compression error is even across the image.",
                "none",
                "neutral",
                details,
            )
        return ExtractorOutput(evidence=[ev], layers=[layer])
