"""Aggregation and verdict bands (design doc Section 5).

* Overall score = max over the individual checks (``MML_AGGREGATION=max``): one
  suspicious detector is enough to raise a flag (recall over precision).
* ``weighted`` and ``mean_logit`` (A5, ``services/aggregate.py``) are the alternatives
  the benchmark compares (``python -m bench --compare-aggregations``).
* Bands must equal the frontend's ``VITE_BAND_LOW`` / ``VITE_BAND_HIGH``.
"""

from __future__ import annotations

import math

from app.core.config import settings
from app.schemas import Evidence, ModelScore, Verdict
from app.services.aggregate import AggregationError, combine


def verdict_for(p: float) -> Verdict:
    if p >= settings.band_high:
        return "likely_fake"
    if p <= settings.band_low:
        return "likely_real"
    return "uncertain"


# Softmax probabilities summed over classes can overshoot by float rounding (1.0000001):
# within this tolerance a value is clamped; beyond it, the model output is broken.
PROBABILITY_TOLERANCE = 1e-6


class ModelOutputError(RuntimeError):
    """A detector produced a non-probability. Surfaces as "Internal error during analysis."
    (logged), never as a verdict: earlier, a NaN could silently turn the
    verdict into "uncertain" or not, depending on the order of the scores."""


def checked_probability(p: float, source: str) -> float:
    """Clamp float noise into [0, 1]; refuse NaN, infinity and real out-of-range values."""
    if not math.isfinite(p) or p < -PROBABILITY_TOLERANCE or p > 1 + PROBABILITY_TOLERANCE:
        raise ModelOutputError(f"{source} returned a non-probability score")
    return min(max(p, 0.0), 1.0)


def aggregate(scores: list[ModelScore]) -> float:
    """Overall score under ``MML_AGGREGATION`` (strategies in ``services/aggregate.py``)."""
    if not scores:
        raise ValueError("aggregate() needs at least one score")
    values = [checked_probability(s.fake_probability, s.model) for s in scores]
    try:
        return combine(settings.aggregation, values, scores, settings.aggregation_weights)
    except AggregationError as exc:
        raise ModelOutputError(str(exc)) from exc


# --------------------------------------------- evidence policy (A1/A2)
# Only deterministic provenance may move the verdict: a valid C2PA manifest that declares
# generative AI, a decoded known watermark, or (E5) a match against confirmed fakes. Classical
# forensics and metadata stay "display only" until the benchmark (C1) calibrates them.
OVERRIDE_KINDS = frozenset({"c2pa", "watermark", "known_match"})


def provenance_override(evidence: list[Evidence]) -> Evidence | None:
    """The finding that forces ``likely_fake`` under ``MML_EVIDENCE_POLICY=provenance_override``."""
    if settings.evidence_policy != "provenance_override":
        return None
    for ev in evidence:
        if ev.kind in OVERRIDE_KINDS and ev.strength == "strong" and ev.direction == "fake":
            return ev
    return None
