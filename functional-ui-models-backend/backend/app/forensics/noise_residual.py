"""A3. Noise-residual consistency (docs/features/01-detection.md).

Every camera leaves sensor noise that is roughly uniform across one photo.
Subtract a 3x3 median-filtered copy to isolate that noise, then measure its
strength per block with a robust estimator (median absolute deviation, x1.4826
to match a Gaussian std). A pasted or generated region usually carries a
different noise level from its surroundings.

Texture leaks into the residual (edges look "noisy"), so cells are compared only
with cells of similar texture: the residual is divided by the local gradient
energy, then the max/median ratio is taken over textured cells. This keeps
highly detailed but authentic photos from lighting up everywhere.
"""

from __future__ import annotations

from app.core.config import settings
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput
from app.forensics.grids import hotspot, inconsistency, luminance, normalise, to_values
from app.schemas import ForensicLayer

TEXTURE_MIN = 1.0


def residual_maps(image, grid: int):  # type: ignore[no-untyped-def]
    """Return (noise sigma grid, texture grid) for an RGB PIL image."""
    import cv2  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415

    y = luminance(image)
    y8 = np.clip(y, 0, 255).astype(np.uint8)
    residual = y - cv2.medianBlur(y8, 3).astype(np.float32)
    gx = cv2.Sobel(y, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(y, cv2.CV_32F, 0, 1, ksize=3)
    gradient = np.sqrt(gx * gx + gy * gy)

    h, w = y.shape
    rows, cols = min(grid, h), min(grid, w)
    re = np.linspace(0, h, rows + 1).astype(int)
    ce = np.linspace(0, w, cols + 1).astype(int)
    sigma = np.zeros((rows, cols))
    texture = np.zeros((rows, cols))
    for i in range(rows):
        for j in range(cols):
            cell = residual[re[i] : re[i + 1], ce[j] : ce[j + 1]]
            if cell.size == 0:
                continue
            mad = np.median(np.abs(cell - np.median(cell)))
            sigma[i, j] = 1.4826 * mad
            texture[i, j] = float(np.median(gradient[re[i] : re[i + 1], ce[j] : ce[j + 1]]))
    return sigma, texture


def noise_inconsistency(sigma, texture) -> tuple[float, float]:  # type: ignore[no-untyped-def]
    """(max/median of texture-normalised noise over textured cells, textured fraction)."""
    import numpy as np  # noqa: PLC0415

    mask = texture >= TEXTURE_MIN
    fraction = float(mask.mean()) if mask.size else 0.0
    if mask.sum() < 4:
        return 0.0, fraction
    # Normalise by sqrt(texture): noise grows with detail, but more slowly than edges do.
    normalised = sigma[mask] / np.sqrt(texture[mask] + 1.0)
    return inconsistency(normalised), fraction


class NoiseResidualExtractor(EvidenceExtractor):
    name = "noise_residual"
    kind = "noise_residual"
    media_types = ("image",)
    requires = ("numpy", "cv2")
    needs_image = True

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        if ctx.image is None:  # not an assert: asserts vanish under python -O
            return ExtractorOutput()
        sigma, texture = residual_maps(ctx.image, settings.forensics_grid)
        ratio, fraction = noise_inconsistency(sigma, texture)
        grid = normalise(sigma)
        rows, cols = grid.shape
        layer = ForensicLayer(
            name="Noise level",
            kind="noise_residual",
            rows=rows,
            cols=cols,
            values=to_values(grid),
            description="Strength of the fine grain (sensor noise) in each area. In an untouched photo it is "
            "similar everywhere; a region with a very different level may come from another source.",
        )
        details = {
            "ratio": round(ratio, 2),
            "textured_fraction": round(fraction, 2),
            "threshold": settings.noise_ratio_threshold,
            "hotspot": hotspot(grid),
        }
        if ratio >= settings.noise_ratio_threshold:
            ev = self.evidence(
                "The fine grain of the image is inconsistent in one region (highlighted). That can happen when "
                "parts come from different sources.",
                "weak",
                "fake",
                details,
            )
        else:
            ev = self.evidence("The fine grain (noise) is consistent across the image.", "none", "neutral", details)
        return ExtractorOutput(evidence=[ev], layers=[layer])
