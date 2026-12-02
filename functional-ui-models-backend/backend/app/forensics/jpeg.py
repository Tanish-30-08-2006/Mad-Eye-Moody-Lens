"""A3. JPEG analysis: quantisation tables, chroma subsampling, double compression.

* **Quantisation tables.** Software built on libjpeg scales the standard IJG
  tables (Annex K) by a quality factor; cameras and some apps ship custom tables.
  Matching is order-independent (sorted values), so it doesn't depend on how a
  decoder lists the 64 entries.
* **Double compression** (Popescu & Farid style). Decode, take the 8x8 DCT of the
  luminance, divide low-frequency coefficients by the *current* step and histogram
  them. Saved once, the histogram is smooth; saved twice with a coarser first step,
  it shows periodic peaks and gaps. Score = strongest non-DC peak of the
  histogram's spectrum, relative to the total, averaged over positions.

Double compression means "saved as JPEG more than once", which every re-upload
does. It is reported as **weak neutral**; ELA (A3) is what localises a splice.
"""

from __future__ import annotations

from typing import Any

from app.core.config import settings
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput
from app.schemas import Evidence

# ITU-T T.81 Annex K, natural (row-major) order.
IJG_LUMA = [
    16, 11, 10, 16, 24, 40, 51, 61,
    12, 12, 14, 19, 26, 58, 60, 55,
    14, 13, 16, 24, 40, 57, 69, 56,
    14, 17, 22, 29, 51, 87, 80, 62,
    18, 22, 37, 56, 68, 109, 103, 77,
    24, 35, 55, 64, 81, 104, 113, 92,
    49, 64, 78, 87, 103, 121, 120, 101,
    72, 92, 95, 98, 112, 100, 103, 99,
]  # fmt: skip
# Low-frequency AC positions (row, col) used for the double-compression histogram.
POSITIONS = ((0, 1), (1, 0), (1, 1), (0, 2), (2, 0), (1, 2), (2, 1))
HIST_RANGE = 40
MAX_BLOCKS = 60_000


def ijg_table(quality: int) -> list[int]:
    """libjpeg's ``jpeg_quality_scaling`` applied to the standard luminance table."""
    q = min(max(quality, 1), 100)
    # Integer division, as in libjpeg's C code: with "/" every quality below 50 whose 5000 / q
    # isn't whole (30, 45, ...) produced a wrong table and real libjpeg files read as "custom".
    scale = 5000 // q if q < 50 else 200 - 2 * q
    return [min(max((v * scale + 50) // 100, 1), 255) for v in IJG_LUMA]


def estimate_quality(table: list[int]) -> dict[str, Any]:
    """Exact IJG match -> ("standard", q); otherwise nearest quality by table sum -> ("custom", q)."""
    ordered = sorted(int(v) for v in table)
    for q in range(100, 0, -1):
        if sorted(ijg_table(q)) == ordered:
            return {"tables": "standard", "quality": q}
    total = sum(ordered)
    nearest = min(range(1, 101), key=lambda q: abs(sum(ijg_table(q)) - total))
    return {"tables": "custom", "quality": nearest}


def _dct_matrix():  # type: ignore[no-untyped-def]
    import numpy as np  # noqa: PLC0415

    c = np.zeros((8, 8))
    for u in range(8):
        alpha = np.sqrt(1 / 8) if u == 0 else np.sqrt(2 / 8)
        for x in range(8):
            c[u, x] = alpha * np.cos((2 * x + 1) * u * np.pi / 16)
    return c


def block_dct(luma):  # type: ignore[no-untyped-def]
    """8x8 orthonormal DCT-II of every aligned block (= the JPEG FDCT), vectorised."""
    import numpy as np  # noqa: PLC0415

    h, w = (luma.shape[0] // 8) * 8, (luma.shape[1] // 8) * 8
    blocks = luma[:h, :w].reshape(h // 8, 8, w // 8, 8).transpose(0, 2, 1, 3).reshape(-1, 8, 8)
    if blocks.shape[0] > MAX_BLOCKS:
        rng = np.random.default_rng(0)  # deterministic subsample: same file, same score
        blocks = blocks[rng.choice(blocks.shape[0], MAX_BLOCKS, replace=False)]
    c = _dct_matrix()
    return np.einsum("ux,nxy,vy->nuv", c, blocks - 128.0, c)


def double_compression_score(luma, table: list[int]) -> float:  # type: ignore[no-untyped-def]
    import numpy as np  # noqa: PLC0415

    coeffs = block_dct(luma)
    q = np.asarray(table, dtype=np.float64).reshape(8, 8)
    scores = []
    for r, c in POSITIONS:
        values = np.rint(coeffs[:, r, c] / q[r, c]).astype(int)
        values = values[(values != 0) & (np.abs(values) <= HIST_RANGE)]
        if values.size < 500:
            continue
        hist = np.bincount(values + HIST_RANGE, minlength=2 * HIST_RANGE + 1).astype(np.float64)
        # Fold +/- (the Laplacian is symmetric) and drop the empty zero bin.
        folded = hist[HIST_RANGE + 1 :] + hist[:HIST_RANGE][::-1]
        folded = folded[: max(8, int(np.max(np.nonzero(folded)[0])) + 1)] if folded.any() else folded
        if folded.size < 8:
            continue
        envelope = np.convolve(folded, np.ones(5) / 5, mode="same") + 1e-9
        ripple = folded / envelope - 1.0
        mag = np.abs(np.fft.rfft(ripple * np.hanning(ripple.size)))
        if mag.size < 3 or mag.sum() <= 0:
            continue
        scores.append(float(np.max(mag[2:]) / mag.sum()))
    return float(np.mean(scores)) if scores else 0.0


class JpegExtractor(EvidenceExtractor):
    name = "jpeg"
    kind = "jpeg"
    media_types = ("image",)
    requires = ("numpy", "PIL")

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        import numpy as np  # noqa: PLC0415
        from PIL import Image, JpegImagePlugin  # noqa: PLC0415

        with Image.open(ctx.path) as img:
            if img.format != "JPEG":
                return ExtractorOutput()
            tables = getattr(img, "quantization", None) or {}
            sampling = JpegImagePlugin.get_sampling(img)
            luma = np.asarray(img.convert("YCbCr"), dtype=np.float32)[..., 0]
        if 0 not in tables:
            return ExtractorOutput()
        table = [int(v) for v in tables[0]]
        quality = estimate_quality(table)
        double = double_compression_score(luma, table)
        subsampling = {0: "4:4:4", 1: "4:2:2", 2: "4:2:0"}.get(sampling, "other")
        details = {
            **quality,
            "chroma_subsampling": subsampling,
            "double_compression": round(double, 3),
            "threshold": settings.jpeg_double_threshold,
        }
        evidence: list[Evidence] = []
        if double >= settings.jpeg_double_threshold:
            evidence.append(
                self.evidence(
                    "The image was saved as JPEG at least twice. Re-uploads do this too, so it only means the file "
                    "isn't straight from a camera.",
                    "weak",
                    "neutral",
                    details,
                )
            )
        if quality["tables"] == "custom":
            evidence.append(
                self.evidence(
                    f"Saved with custom compression tables (about quality {quality['quality']}), as cameras and "
                    "some apps do.",
                    "weak",
                    "real",
                    details,
                )
            )
        if not evidence:
            evidence.append(
                self.evidence(
                    f"Saved with standard compression at quality {quality['quality']}; no sign of repeated saving.",
                    "none",
                    "neutral",
                    details,
                )
            )
        return ExtractorOutput(evidence=evidence, details={"jpeg": details})
