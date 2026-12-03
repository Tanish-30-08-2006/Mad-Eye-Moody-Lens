"""A5: pluggable aggregation (app/services/aggregate.py) and its benchmark comparison."""

from __future__ import annotations

import math

import pytest
from hypothesis import given
from hypothesis import settings as hsettings
from hypothesis import strategies as st
from pydantic import ValidationError

from app.core.config import Settings, settings
from app.detectors.registry import get_registry
from app.schemas import ModelScore
from app.services import aggregate as agg
from app.services.verdict import ModelOutputError, aggregate, verdict_for
from bench.aggregation import compare
from bench.datasets import Sample
from bench.runners import Scored
from tests.conftest import png_bytes

EQUAL = {"ai_generated_image": 1.0, "face_manipulation": 1.0, "synthetic_speech": 1.0}


def scores(*ps: float) -> list[ModelScore]:
    tasks = ("ai_generated_image", "face_manipulation", "synthetic_speech")
    return [ModelScore(model=f"m{i}", task=tasks[i % 3], fake_probability=p) for i, p in enumerate(ps)]


def combine(strategy: str, *ps: float, weights=EQUAL) -> float:  # noqa: ANN001
    ss = scores(*ps)
    return agg.combine(strategy, [s.fake_probability for s in ss], ss, weights)


# ------------------------------------------------------------- strategies
@pytest.mark.parametrize(
    ("strategy", "ps", "expected", "verdict"),
    [
        # A real photo with a face: the image model is unsure, the face model confident it's real.
        ("max", (0.7, 0.1), 0.7, "likely_fake"),
        ("weighted", (0.7, 0.1), 0.4, "uncertain"),
        ("mean_logit", (0.7, 0.1), 0.3374, "likely_real"),
        # Two checks that agree stay where they are under every strategy.
        ("max", (0.9, 0.9), 0.9, "likely_fake"),
        ("weighted", (0.9, 0.9), 0.9, "likely_fake"),
        ("mean_logit", (0.9, 0.9), 0.9, "likely_fake"),
        # A single check is passed through.
        ("mean_logit", (0.42,), 0.42, "uncertain"),
    ],
)
def test_strategy_table(strategy, ps, expected, verdict):
    value = combine(strategy, *ps)
    assert value == pytest.approx(expected, abs=1e-4)
    assert verdict_for(value) == verdict


def test_mean_logit_lets_the_confident_check_count_more():
    assert combine("mean_logit", 0.99, 0.6) > combine("weighted", 0.99, 0.6)
    assert combine("mean_logit", 0.3, 0.7) == pytest.approx(0.5)  # symmetric opinions cancel


def test_saturated_scores_stay_finite():
    assert 0.0 <= combine("mean_logit", 1.0, 0.0) <= 1.0
    assert combine("mean_logit", 1.0, 1.0) == pytest.approx(1.0, abs=1e-3)


def test_weights_apply_to_both_averages():
    heavy_face = {**EQUAL, "face_manipulation": 3.0}
    assert combine("weighted", 0.9, 0.1, weights=heavy_face) == pytest.approx((0.9 + 0.3) / 4)
    assert combine("mean_logit", 0.9, 0.1, weights=heavy_face) < combine("mean_logit", 0.9, 0.1)


@hsettings(max_examples=200, deadline=None)
@given(
    st.sampled_from(agg.STRATEGIES),
    st.lists(st.floats(min_value=0.0, max_value=1.0, allow_nan=False), min_size=1, max_size=4),
)
def test_every_strategy_stays_between_the_extremes_whatever_the_order(strategy, ps):
    value = combine(strategy, *ps)
    assert round(min(ps), 4) - 1e-3 <= value <= round(max(ps), 4) + 1e-3
    assert combine(strategy, *reversed(ps)) == pytest.approx(value, abs=1e-4)


def test_errors():
    with pytest.raises(agg.AggregationError, match="at least one"):
        agg.combine("max", [], [], EQUAL)
    with pytest.raises(agg.AggregationError, match="unknown aggregation"):
        combine("rank", 0.5)
    with pytest.raises(agg.AggregationError, match="sum to zero"):
        combine("mean_logit", 0.5, weights={"ai_generated_image": 0.0})


def test_verdict_aggregate_reports_zero_weights_as_a_model_output_error(monkeypatch):
    monkeypatch.setattr(settings, "aggregation", "weighted")
    monkeypatch.setattr(settings, "aggregation_weights", {"ai_generated_image": 0.0})
    with pytest.raises(ModelOutputError, match="sum to zero"):
        aggregate(scores(0.5))


def test_config_refuses_unknown_strategies():
    with pytest.raises(ValidationError):
        Settings(aggregation="rank")


@pytest.mark.parametrize(("ps", "agree"), [((0.5,), None), ((0.9, 0.7), True), ((0.9, 0.6), True), ((0.9, 0.5), False)])
def test_models_agree(ps, agree):
    assert agg.models_agree(scores(*ps)) is agree


# -------------------------------------------------------------- the API
def _image(client) -> dict:  # noqa: ANN001
    r = client.post("/api/v1/analyze/image", files={"file": ("a.png", png_bytes(), "image/png")})
    assert r.status_code == 200, r.text
    return r.json()


def test_result_says_how_checks_were_combined(client):
    body = _image(client)  # stub image 0.9, face 0.8
    assert body["details"]["aggregation"] == "max" and body["details"]["models_agree"] is True
    assert "models.disagree" not in {i["id"] for i in body["summary"]}


def test_disagreeing_checks_under_mean_logit(client, monkeypatch):
    monkeypatch.setattr(settings, "aggregation", "mean_logit")
    monkeypatch.setattr(get_registry()["face"], "p", 0.1)
    body = _image(client)
    assert body["details"] == {**body["details"], "aggregation": "mean_logit", "models_agree": False}
    expected = combine("mean_logit", 0.9, 0.1)
    assert body["fake_probability"] == expected and body["verdict"] == verdict_for(expected)
    line = next(i for i in body["summary"] if i["id"] == "models.disagree")
    assert "more confident one counts more" in line["text"] and len(line["text"]) <= 140


def test_a_single_check_has_no_agreement_flag(client, monkeypatch):
    monkeypatch.setattr(get_registry()["face"], "faces", False)
    assert "models_agree" not in _image(client)["details"]


# --------------------------------------------------------- the benchmark
def test_benchmark_comparison_counts_false_alarms_on_real_photos_with_faces():
    def sample(i: int, label: int) -> Scored:
        return Scored(Sample(path=f"{i}.png", label=label), score=0.0, seconds=0.1)

    rows = [sample(0, 0), sample(1, 0), sample(2, 1), sample(3, 1)]
    per_check = {
        "0.png": scores(0.7, 0.1),  # real, face found: max flags it, the averages don't
        "1.png": scores(0.2),  # real, no face
        "2.png": scores(0.9, 0.9),  # fake
        "3.png": scores(0.95),  # fake, no face
    }
    by = {r["strategy"]: r for r in compare(rows, per_check, 0.35, 0.65, EQUAL)}
    assert set(by) == set(agg.STRATEGIES)
    assert by["max"]["n_real_with_faces"] == 1
    assert by["max"]["false_alarm_rate_with_faces"] == 1.0
    assert by["weighted"]["false_alarm_rate_with_faces"] == 0.0
    assert by["mean_logit"]["false_alarm_rate_with_faces"] == 0.0
    assert by["max"]["miss_rate"] == 0.0 and not math.isnan(by["max"]["auc"])


def test_benchmark_flag_needs_the_pipeline_target(tmp_path):
    from bench.__main__ import main

    with pytest.raises(SystemExit):
        main(["--target", "image", "--data", str(tmp_path), "--compare-aggregations"])
