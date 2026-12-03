"""Shared numeric helpers for the image forensics extractors (A3).

Everything here turns an image into *block statistics*: a coarse ``rows x cols``
grid of numbers. Grids are what leave the worker (``ForensicLayer``); the pixels
never do. The browser scales a grid over the user's own copy of the file, exactly
like the Grad-CAM overlay.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import TYPE_CHECKING, Any

from app.core.config import settings

if TYPE_CHECKING:  # pragma: no cover
    import numpy as np
    from PIL.Image import Image


def luminance(img: Image) -> np.ndarray:
    """ITU-R BT.601 luma as float32 in [0, 255], centre-cropped to ``MML_FORENSICS_MAX_SIDE``."""
    import numpy as np  # noqa: PLC0415

    arr = np.asarray(img.convert("RGB"), dtype=np.float32)
    y = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    return centre_crop(y, settings.forensics_max_side)


def centre_crop(arr: np.ndarray, max_side: int) -> np.ndarray:
    h, w = arr.shape[:2]
    top = max(0, (h - max_side) // 2)
    left = max(0, (w - max_side) // 2)
    return arr[top : top + min(h, max_side), left : left + min(w, max_side)]


def block_reduce(values: np.ndarray, grid: int, reducer: str = "mean") -> np.ndarray:
    """Reduce a 2-D array to ``grid x grid`` cells (cells cover the image; edges absorb rest)."""
    import numpy as np  # noqa: PLC0415

    h, w = values.shape
    rows, cols = min(grid, h), min(grid, w)
    row_edges = np.linspace(0, h, rows + 1).astype(int)
    col_edges = np.linspace(0, w, cols + 1).astype(int)
    out = np.zeros((rows, cols), dtype=np.float64)
    reducers: dict[str, Callable[[np.ndarray], Any]] = {
        "mean": np.mean,
        "std": np.std,
        "median": np.median,
        "max": np.max,
    }
    fn = reducers[reducer]
    for i in range(rows):
        band = values[row_edges[i] : row_edges[i + 1]]
        for j in range(cols):
            cell = band[:, col_edges[j] : col_edges[j + 1]]
            out[i, j] = float(fn(cell)) if cell.size else 0.0
    return out


def normalise(grid: np.ndarray, percentile: float = 99.0) -> np.ndarray:
    """Scale to [0, 1] by a high percentile, so one outlier cell can't flatten the map."""
    import numpy as np  # noqa: PLC0415

    top = float(np.percentile(grid, percentile)) if grid.size else 0.0
    if top <= 1e-12:
        return np.zeros_like(grid, dtype=np.float64)
    return np.clip(grid / top, 0.0, 1.0)


def inconsistency(grid: np.ndarray, floor: float = 1e-6) -> float:
    """max / median over cells: ~1-3 for uniform statistics, large when one region differs."""
    import numpy as np  # noqa: PLC0415

    flat = grid[np.isfinite(grid)].ravel()
    if flat.size == 0:
        return 0.0
    med = float(np.median(flat))
    return float(np.max(flat) / max(med, floor))


def hotspot(grid: np.ndarray) -> dict[str, Any]:
    """Where the strongest cell is, as fractions of width/height (no pixel coordinates)."""
    import numpy as np  # noqa: PLC0415

    rows, cols = grid.shape
    i, j = np.unravel_index(int(np.argmax(grid)), grid.shape)
    return {
        "row": int(i),
        "col": int(j),
        "x": round(float((j + 0.5) / cols), 3),
        "y": round(float((i + 0.5) / rows), 3),
    }


def to_values(grid: np.ndarray, digits: int = 3) -> list[float]:
    return [round(float(v), digits) for v in grid.ravel()]
