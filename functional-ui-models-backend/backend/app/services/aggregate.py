"""A5. Pluggable score aggregation (docs/features/01-detection.md).

The overall score combines the per-check scores (``scores[]``) into one number, which
the fixed bands turn into a verdict. ``MML_AGGREGATION`` picks the strategy; the bands
never change. Strategies, one function each:

* ``max`` (the default, CLAUDE.md): one suspicious check is enough. Recall over precision.
* ``weighted``: weighted mean by task (``MML_AGGREGATION_WEIGHTS``). The documented fallback
  if the image model raises false alarms on real photos with faces.
* ``mean_logit``: weighted mean in log-odds, then back to a probability. Unlike the plain
  mean, a confident check (0.99) outweighs an unsure one (0.6) instead of being averaged
  towards it, which is the usual way to pool independent detectors.

``rank`` (mentioned in the catalogue) needs each model's score distribution on real media
to turn a score into a percentile. That is a benchmark output (C1) that doesn't exist yet,
so it is not offered. The benchmark's ``--compare-aggregations`` measures all strategies on
the same scores, which is how the "max vs weighted" open item gets decided.

Pure Python on result data: safe to import in the API process.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Mapping, Sequence
from typing import get_args

from app.schemas import Aggregation, ModelScore

STRATEGIES: tuple[str, ...] = get_args(Aggregation)
# Checks further apart than this "disagree": details.models_agree is False, the summary adds a line.
DISAGREEMENT = 0.3
# Log-odds of 0 or 1 are infinite; clamp so one saturated model can't decide alone by infinity.
LOGIT_EPS = 1e-4


class AggregationError(ValueError):
    """The inputs can't be aggregated (no scores, or weights that sum to zero)."""


def _weights(scores: Sequence[ModelScore], weights: Mapping[str, float]) -> list[float]:
    w = [weights.get(s.task, 1.0) for s in scores]
    if sum(w) <= 0:  # the config validator forbids this; never divide by zero at request time
        raise AggregationError("aggregation weights sum to zero")
    return w


def agg_max(values: Sequence[float], scores: Sequence[ModelScore], weights: Mapping[str, float]) -> float:
    return max(values)


def agg_weighted(values: Sequence[float], scores: Sequence[ModelScore], weights: Mapping[str, float]) -> float:
    w = _weights(scores, weights)
    return sum(wi * v for wi, v in zip(w, values, strict=True)) / sum(w)


def _logit(p: float) -> float:
    p = min(max(p, LOGIT_EPS), 1 - LOGIT_EPS)
    return math.log(p / (1 - p))


def agg_mean_logit(values: Sequence[float], scores: Sequence[ModelScore], weights: Mapping[str, float]) -> float:
    w = _weights(scores, weights)
    z = sum(wi * _logit(v) for wi, v in zip(w, values, strict=True)) / sum(w)
    return 1 / (1 + math.exp(-z))


AGGREGATORS: dict[str, Callable[[Sequence[float], Sequence[ModelScore], Mapping[str, float]], float]] = {
    "max": agg_max,
    "weighted": agg_weighted,
    "mean_logit": agg_mean_logit,
}


def combine(
    strategy: str, values: Sequence[float], scores: Sequence[ModelScore], weights: Mapping[str, float]
) -> float:
    """The overall score in [0, 1], rounded to 4 places. ``values`` are the checked probabilities."""
    if not values:
        raise AggregationError("aggregation needs at least one score")
    if strategy not in AGGREGATORS:
        raise AggregationError(f"unknown aggregation {strategy!r}; use one of {list(STRATEGIES)}")
    value = AGGREGATORS[strategy](values, scores, weights)
    return round(min(max(value, 0.0), 1.0), 4)


def models_agree(scores: Sequence[ModelScore]) -> bool | None:
    """True when every check is within ``DISAGREEMENT`` of the others; None for a single check."""
    if len(scores) < 2:
        return None
    values = [s.fake_probability for s in scores]
    # Rounded: 0.9 - 0.6 is 0.30000000000000004 in floats, and "within 0.3" must include 0.3.
    return round(max(values) - min(values), 6) <= DISAGREEMENT
