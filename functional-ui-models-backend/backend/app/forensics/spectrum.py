"""A3. Frequency-spectrum analysis (docs/features/01-detection.md).

Up-sampling layers in GANs and diffusion decoders (transposed convolutions,
pixel shuffles) leave **periodic** traces: sharp isolated peaks in the 2-D
spectrum of the high-pass residual, which camera images don't have.

Method:
1. luminance, centre crop to a power-of-two square (<= 1024), subtract a Gaussian
   blur (sigma 1) to keep the fine residual;
2. Hann window, 2-D FFT, log magnitude, shift DC to the centre;
3. peak prominence: subtract a median-filtered background, ignore the low-frequency
   disc (radius < 10 % of the size), and express the strongest remaining value as a
   z-score over that region;
4. azimuthal average into 64 radial bins (returned for the evidence viewer).

The spectrum is not an image position, so its layer has ``spatial=False``.
"""

from __future__ import annotations

from app.core.config import settings
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput
from app.forensics.grids import luminance, normalise, to_values
from app.schemas import ForensicLayer

RADIAL_BINS = 64
LOW_FREQ_RADIUS = 0.10


def _square(y):  # type: ignore[no-untyped-def]
    side = 1
    limit = min(y.shape[0], y.shape[1], 1024)
    while side * 2 <= limit:
        side *= 2
    top = (y.shape[0] - side) // 2
    left = (y.shape[1] - side) // 2
    return y[top : top + side, left : left + side]


def log_spectrum(image):  # type: ignore[no-untyped-def]
    import cv2  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415

    y = _square(luminance(image))
    residual = y - cv2.GaussianBlur(y, (0, 0), 1.0)
    n = residual.shape[0]
    window = np.outer(np.hanning(n), np.hanning(n)).astype(np.float32)
    spec = np.fft.fftshift(np.abs(np.fft.fft2(residual * window)))
    return np.log1p(spec)


def peak_prominence(spec) -> tuple[float, tuple[float, float]]:  # type: ignore[no-untyped-def]
    """z-score of the strongest isolated peak outside the low-frequency disc, and its position."""
    import numpy as np  # noqa: PLC0415
    from scipy.ndimage import median_filter  # noqa: PLC0415

    n = spec.shape[0]
    background = median_filter(spec, size=9, mode="reflect")
    excess = spec - background
    yy, xx = np.mgrid[0:n, 0:n]
    radius = np.hypot(yy - n / 2, xx - n / 2) / (n / 2)
    region = radius >= LOW_FREQ_RADIUS
    values = excess[region]
    std = float(values.std())
    if std <= 1e-9:
        return 0.0, (0.0, 0.0)
    masked = np.where(region, excess, -np.inf)
    i, j = np.unravel_index(int(np.argmax(masked)), masked.shape)
    z = (float(excess[i, j]) - float(values.mean())) / std
    # Position as normalised frequency in [-0.5, 0.5] (cycles per pixel).
    return z, (round(float((j - n / 2) / n), 4), round(float((i - n / 2) / n), 4))


def radial_profile(spec, bins: int = RADIAL_BINS) -> list[float]:  # type: ignore[no-untyped-def]
    import numpy as np  # noqa: PLC0415

    n = spec.shape[0]
    yy, xx = np.mgrid[0:n, 0:n]
    r = np.hypot(yy - n / 2, xx - n / 2) / (n / 2)
    idx = np.clip((r * bins).astype(int), 0, bins - 1)
    sums = np.bincount(idx.ravel(), weights=spec.ravel(), minlength=bins)
    counts = np.bincount(idx.ravel(), minlength=bins)
    profile = sums / np.maximum(counts, 1)
    return [round(float(v), 4) for v in profile]


class SpectrumExtractor(EvidenceExtractor):
    name = "spectrum"
    kind = "spectrum"
    media_types = ("image",)
    requires = ("numpy", "cv2", "scipy")
    needs_image = True

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        import numpy as np  # noqa: PLC0415

        if ctx.image is None:  # not an assert: asserts vanish under python -O
            return ExtractorOutput()
        if min(ctx.image.size) < 64:
            return ExtractorOutput()
        spec = log_spectrum(ctx.image)
        z, where = peak_prominence(spec)
        grid_n = settings.forensics_grid
        n = spec.shape[0]
        step = max(1, n // grid_n)
        coarse = spec[: step * grid_n, : step * grid_n].reshape(grid_n, step, grid_n, step).max(axis=(1, 3))
        coarse = normalise(coarse - float(np.min(coarse)))
        layer = ForensicLayer(
            name="Frequency spectrum",
            kind="spectrum",
            rows=grid_n,
            cols=grid_n,
            values=to_values(coarse),
            spatial=False,
            description="Fine-detail frequencies, centre = coarse detail, edges = finest detail. Bright isolated "
            "dots away from the centre are regular patterns that image generators often leave.",
        )
        details = {
            "peak_z": round(z, 2),
            "peak_frequency": list(where),
            "threshold": settings.spectrum_peak_threshold,
            "radial_profile": radial_profile(spec),
            "size": n,
        }
        if z >= settings.spectrum_peak_threshold:
            ev = self.evidence(
                "The image has a regular, repeating fine pattern that cameras don't produce but image generators "
                "often do.",
                "weak",
                "fake",
                details,
            )
        else:
            ev = self.evidence("No unusual repeating pattern in the fine detail.", "none", "neutral", details)
        return ExtractorOutput(evidence=[ev], layers=[layer])
