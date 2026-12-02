"""A5 + C1: compare aggregation strategies on the same per-check scores.

    python -m bench --target pipeline-image --compare-aggregations --data ../data/faces-real-and-fake

Each sample is scored once through the production image pipeline; its per-check
``scores[]`` are kept and re-aggregated under every strategy in
``app.services.aggregate.STRATEGIES``. So the strategies are compared on identical model
outputs, and the only thing that differs is the combination rule.

The open item in CLAUDE.md ("max vs weighted") is decided by the **false-alarm rate on
real photos with faces**: the case where the face check adds a second chance to raise a
flag. That subset is reported separately (``*_with_faces``).
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from typing import Any

import numpy as np

from app.schemas import ModelScore
from app.services.aggregate import STRATEGIES, combine
from bench.metrics import band_report, summarise
from bench.runners import Scored

ROW_KEYS = ("auc", "eer", "uncertain_rate", "decided_accuracy", "false_alarm_rate", "miss_rate")


def recording_pipeline_scorer(store: dict[str, list[ModelScore]]) -> Callable[[str], float]:
    """The ``pipeline-image`` scorer, also keeping each sample's per-check scores in ``store``."""
    from app.services.pipelines import run_image  # noqa: PLC0415 - worker-only imports

    def score(path: str) -> float:
        result = run_image(path, "0" * 32).result
        store[path] = list(result.scores)
        return float(result.fake_probability)

    return score


def compare(
    scored: list[Scored],
    store: Mapping[str, list[ModelScore]],
    low: float,
    high: float,
    weights: Mapping[str, float],
) -> list[dict[str, Any]]:
    """One row per strategy: headline metrics overall, plus false alarms on real photos with faces."""
    kept = [s for s in scored if store.get(s.sample.path)]
    y = np.array([s.sample.label for s in kept], dtype=int)
    with_faces = np.array([len(store[s.sample.path]) > 1 for s in kept], dtype=bool)
    real_faces = (y == 0) & with_faces
    rows = []
    for strategy in STRATEGIES:
        p = np.array(
            [
                combine(strategy, [m.fake_probability for m in store[s.sample.path]], store[s.sample.path], weights)
                for s in kept
            ],
            dtype=float,
        )
        row: dict[str, Any] = {"strategy": strategy, "n": len(kept)}
        if kept:
            metrics = summarise(y, p, low, high)
            row.update({k: metrics[k] for k in ROW_KEYS})
        row["n_real_with_faces"] = int(real_faces.sum())
        row["false_alarm_rate_with_faces"] = (
            band_report(y[real_faces], p[real_faces], low, high).false_alarm_rate if real_faces.any() else None
        )
        rows.append(row)
    return rows
