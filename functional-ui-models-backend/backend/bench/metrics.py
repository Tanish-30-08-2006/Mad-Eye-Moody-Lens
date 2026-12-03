"""C1/C2 metrics, in plain NumPy (docs/features/03-evaluation.md).

No scikit-learn at run time: CI checks these against hand-computed values
(``tests/bench/test_metrics.py``) and, when sklearn is installed, against sklearn.

Conventions: ``y`` is 1 for fake, 0 for real; ``p`` is the score, higher = more fake.
Ties are handled exactly (AUC = Mann-Whitney U with average ranks).
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any

import numpy as np


def _arrays(y: Any, p: Any) -> tuple[np.ndarray, np.ndarray]:
    y_arr = np.asarray(y, dtype=np.int64).ravel()
    p_arr = np.asarray(p, dtype=np.float64).ravel()
    if y_arr.shape != p_arr.shape:
        raise ValueError("labels and scores differ in length")
    if not np.isfinite(p_arr).all():
        raise ValueError("scores must be finite")
    return y_arr, p_arr


def both_classes(y: Any) -> bool:
    y_arr = np.asarray(y)
    return bool((y_arr == 1).any() and (y_arr == 0).any())


def roc_curve(y: Any, p: Any) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """(fpr, tpr, thresholds), thresholds descending; starts at (0, 0) with threshold +inf."""
    y_arr, p_arr = _arrays(y, p)
    order = np.argsort(-p_arr, kind="mergesort")
    p_sorted, y_sorted = p_arr[order], y_arr[order]
    distinct = np.where(np.diff(p_sorted))[0]  # last index of each tie group
    ends = np.r_[distinct, y_sorted.size - 1]
    tps = np.cumsum(y_sorted)[ends]
    fps = (ends + 1) - tps
    pos, neg = max(int(y_arr.sum()), 1), max(int((1 - y_arr).sum()), 1)
    fpr = np.r_[0.0, fps / neg]
    tpr = np.r_[0.0, tps / pos]
    thresholds = np.r_[np.inf, p_sorted[ends]]
    return fpr, tpr, thresholds


def auc(y: Any, p: Any) -> float:
    """ROC-AUC as P(score_fake > score_real) + 0.5 * P(tie) (Mann-Whitney U)."""
    y_arr, p_arr = _arrays(y, p)
    if not both_classes(y_arr):
        return float("nan")
    ranks = _average_ranks(p_arr)
    n_pos = int(y_arr.sum())
    n_neg = y_arr.size - n_pos
    u = ranks[y_arr == 1].sum() - n_pos * (n_pos + 1) / 2
    return float(u / (n_pos * n_neg))


def _average_ranks(values: np.ndarray) -> np.ndarray:
    order = np.argsort(values, kind="mergesort")
    ranks = np.empty(values.size, dtype=np.float64)
    sorted_vals = values[order]
    i = 0
    while i < values.size:
        j = i
        while j + 1 < values.size and sorted_vals[j + 1] == sorted_vals[i]:
            j += 1
        ranks[order[i : j + 1]] = (i + j) / 2 + 1  # 1-based average rank of the tie group
        i = j + 1
    return ranks


def eer(y: Any, p: Any) -> float:
    """Equal error rate: where false-alarm rate = miss rate (linear interpolation on the ROC)."""
    y_arr, p_arr = _arrays(y, p)
    if not both_classes(y_arr):
        return float("nan")
    fpr, tpr, _ = roc_curve(y_arr, p_arr)
    fnr = 1 - tpr
    diff = fnr - fpr  # decreasing from 1 to -1 along the curve
    idx = int(np.argmax(diff <= 0))
    if idx == 0:
        return float(fpr[0])
    d0, d1 = diff[idx - 1], diff[idx]
    t = d0 / (d0 - d1) if d0 != d1 else 0.0
    return float(fpr[idx - 1] + t * (fpr[idx] - fpr[idx - 1]))


def tpr_at_fpr(y: Any, p: Any, target: float) -> float:
    """Highest detection rate whose false-alarm rate stays <= target (no interpolation: honest)."""
    y_arr, p_arr = _arrays(y, p)
    if not both_classes(y_arr):
        return float("nan")
    fpr, tpr, _ = roc_curve(y_arr, p_arr)
    ok = fpr <= target + 1e-12
    return float(tpr[ok].max()) if ok.any() else 0.0


@dataclass
class BandReport:
    """Production bands: <= low likely_real, >= high likely_fake, otherwise uncertain."""

    low: float
    high: float
    n: int
    uncertain_rate: float
    # Accuracy over the samples that got a decided verdict (uncertain excluded).
    decided_accuracy: float
    # confusion[truth][verdict] counts, truth in {real, fake}.
    confusion: dict[str, dict[str, int]] = field(default_factory=dict)
    false_alarm_rate: float = 0.0  # real files called likely_fake
    miss_rate: float = 0.0  # fake files called likely_real


def band_report(y: Any, p: Any, low: float, high: float) -> BandReport:
    y_arr, p_arr = _arrays(y, p)
    verdict = np.where(p_arr >= high, "likely_fake", np.where(p_arr <= low, "likely_real", "uncertain"))
    confusion: dict[str, dict[str, int]] = {}
    for truth, cls in (("real", 0), ("fake", 1)):
        mask = y_arr == cls
        confusion[truth] = {v: int((verdict[mask] == v).sum()) for v in ("likely_real", "uncertain", "likely_fake")}
    decided = verdict != "uncertain"
    correct = ((verdict == "likely_fake") & (y_arr == 1)) | ((verdict == "likely_real") & (y_arr == 0))
    reals, fakes = max(int((y_arr == 0).sum()), 1), max(int((y_arr == 1).sum()), 1)
    return BandReport(
        low=low,
        high=high,
        n=int(y_arr.size),
        uncertain_rate=float((~decided).mean()) if y_arr.size else float("nan"),
        decided_accuracy=float(correct[decided].mean()) if decided.any() else float("nan"),
        confusion=confusion,
        false_alarm_rate=confusion["real"]["likely_fake"] / reals,
        miss_rate=confusion["fake"]["likely_real"] / fakes,
    )


@dataclass
class Reliability:
    """C2 measurement only: does "0.8" mean 80 %? (No correction is fitted: team decision.)"""

    bins: list[dict[str, float]]
    ece: float  # expected calibration error, weighted by bin size


def reliability(y: Any, p: Any, n_bins: int = 10) -> Reliability:
    y_arr, p_arr = _arrays(y, p)
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    idx = np.clip(np.digitize(np.clip(p_arr, 0, 1), edges[1:-1], right=True), 0, n_bins - 1)
    bins, ece = [], 0.0
    for b in range(n_bins):
        mask = idx == b
        count = int(mask.sum())
        if count == 0:
            continue
        conf, frac = float(p_arr[mask].mean()), float(y_arr[mask].mean())
        ece += count / y_arr.size * abs(conf - frac)
        bins.append(
            {
                "lo": float(edges[b]),
                "hi": float(edges[b + 1]),
                "count": count,
                "mean_score": conf,
                "fraction_fake": frac,
            }
        )
    return Reliability(bins=bins, ece=float(ece))


def percentile(values: Any, q: float) -> float:
    arr = np.asarray(values, dtype=np.float64)
    return float(np.percentile(arr, q)) if arr.size else float("nan")


def summarise(y: Any, p: Any, low: float, high: float) -> dict[str, Any]:
    """Every headline metric for one (sub)set of samples."""
    y_arr, p_arr = _arrays(y, p)
    bands = band_report(y_arr, p_arr, low, high)
    return {
        "n": int(y_arr.size),
        "n_fake": int(y_arr.sum()),
        "n_real": int((1 - y_arr).sum()),
        "auc": auc(y_arr, p_arr),
        "eer": eer(y_arr, p_arr),
        "tpr_at_1fpr": tpr_at_fpr(y_arr, p_arr, 0.01),
        "tpr_at_5fpr": tpr_at_fpr(y_arr, p_arr, 0.05),
        "uncertain_rate": bands.uncertain_rate,
        "decided_accuracy": bands.decided_accuracy,
        "false_alarm_rate": bands.false_alarm_rate,
        "miss_rate": bands.miss_rate,
        "bands": asdict(bands),
    }
