"""H1 property tests for the verdict maths (docs/features/08-quality-security.md).

Round 6 bugs these pin down:
* a NaN score gave an order-dependent verdict: [0.9, NaN] -> likely_fake but
  [NaN, 0.9] -> NaN / "uncertain" (and NaN isn't valid JSON);
* weighted aggregation divided by zero when the weights summed to 0, and the config
  accepted negative weights;
* the schema accepted fake_probability values of NaN, infinity, 1.7 and -0.2.
"""

from __future__ import annotations

import math

import pytest
from hypothesis import given
from hypothesis import settings as hsettings
from hypothesis import strategies as st
from pydantic import ValidationError

from app.core.config import Settings, settings
from app.schemas import ModelScore, Segment
from app.services.verdict import ModelOutputError, aggregate, checked_probability, verdict_for

TASKS = ["ai_generated_image", "face_manipulation", "synthetic_speech"]
RANK = {"likely_real": 0, "uncertain": 1, "likely_fake": 2}
prob = st.floats(min_value=0, max_value=1)
scores = st.lists(
    st.builds(lambda t, p: ModelScore(model="m", task=t, fake_probability=p), st.sampled_from(TASKS), prob),
    min_size=1,
    max_size=5,
)


@hsettings(max_examples=300, deadline=None)
@given(prob, prob)
def test_banding_is_monotone(a, b):
    lo, hi = sorted([a, b])
    assert RANK[verdict_for(lo)] <= RANK[verdict_for(hi)]


@hsettings(max_examples=300, deadline=None)
@given(scores)
def test_max_aggregation_is_the_highest_score_whatever_the_order(ss):
    value = aggregate(ss)
    assert value == round(max(s.fake_probability for s in ss), 4)
    assert aggregate(list(reversed(ss))) == value and 0.0 <= value <= 1.0


@hsettings(max_examples=200, deadline=None)
@given(scores, st.dictionaries(st.sampled_from(TASKS), st.floats(min_value=0.01, max_value=10), min_size=3))
def test_weighted_mean_stays_between_the_extremes(ss, weights):
    try:
        settings.aggregation, settings.aggregation_weights = "weighted", weights
        value = aggregate(ss)
    finally:
        settings.aggregation = "max"
        settings.aggregation_weights = {t: 1.0 for t in TASKS}
    ps = [s.fake_probability for s in ss]
    assert round(min(ps), 4) - 1e-4 <= value <= round(max(ps), 4) + 1e-4


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf, 1.5, -0.01])
@pytest.mark.parametrize("bad_first", [True, False])
def test_non_probabilities_are_refused_in_any_order(bad, bad_first):
    good = ModelScore.model_construct(model="ok", task="ai_generated_image", fake_probability=0.9)
    broken = ModelScore.model_construct(model="broken", task="face_manipulation", fake_probability=bad)
    with pytest.raises(ModelOutputError, match="broken"):
        aggregate([broken, good] if bad_first else [good, broken])


def test_float_noise_is_clamped_not_refused():
    assert checked_probability(1.0000001, "m") == 1.0
    assert checked_probability(-1e-9, "m") == 0.0


@pytest.mark.parametrize("value", [math.nan, math.inf, 1.7, -0.2])
def test_schema_refuses_non_probabilities(value):
    with pytest.raises(ValidationError):
        ModelScore(model="m", task="ai_generated_image", fake_probability=value)
    with pytest.raises(ValidationError):
        Segment(start=0, end=1, fake_probability=value)


@pytest.mark.parametrize("weights", [{"ai_generated_image": 0.0}, {"face_manipulation": -1.0}, {"x": math.nan}])
def test_config_refuses_non_positive_weights(weights):
    with pytest.raises(ValidationError, match="positive"):
        Settings(aggregation_weights=weights)


def test_a_nan_from_a_model_is_an_honest_error_not_a_verdict(client, monkeypatch):
    from app.detectors.registry import get_registry
    from tests.conftest import png_bytes

    monkeypatch.setattr(get_registry()["image"], "predict_pil", lambda img: math.nan)
    r = client.post("/api/v1/analyze/image", files={"file": ("a.png", png_bytes(), "image/png")})
    assert r.status_code == 500 and r.json() == {"error": "Internal error during analysis."}
