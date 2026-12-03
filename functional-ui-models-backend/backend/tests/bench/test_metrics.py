"""C1 metric code against hand-computed values (and sklearn when installed).

docs/features/03-evaluation.md: "A tiny synthetic dataset ... checks that the metric
code is correct against hand-computed AUC and EER. CI runs this."
"""

from __future__ import annotations

import importlib.util
import math

import numpy as np
import pytest
from hypothesis import given
from hypothesis import settings as hsettings
from hypothesis import strategies as st

from bench.metrics import auc, band_report, eer, reliability, roc_curve, summarise, tpr_at_fpr

# Hand-worked example: 3 real (0.1, 0.4, 0.35), 3 fake (0.8, 0.4, 0.9).
# Pairs fake > real: 0.8 beats 3, 0.9 beats 3, 0.4 beats 0.1 and 0.35, ties 0.4 -> 8 + 0.5 = 8.5 of 9.
Y = [0, 0, 0, 1, 1, 1]
P = [0.1, 0.4, 0.35, 0.8, 0.4, 0.9]


def test_auc_hand_computed_with_tie():
    assert auc(Y, P) == pytest.approx(8.5 / 9)


def test_auc_extremes():
    assert auc([0, 0, 1, 1], [0.1, 0.2, 0.8, 0.9]) == 1.0
    assert auc([0, 0, 1, 1], [0.9, 0.8, 0.2, 0.1]) == 0.0
    assert auc([0, 1], [0.5, 0.5]) == 0.5
    assert math.isnan(auc([1, 1], [0.2, 0.3]))


def test_roc_curve_points():
    fpr, tpr, thr = roc_curve(Y, P)
    # thresholds: inf, 0.9, 0.8, 0.4 (one real + one fake), 0.35, 0.1
    assert thr[0] == math.inf and list(thr[1:]) == [0.9, 0.8, 0.4, 0.35, 0.1]
    assert list(np.round(tpr, 4)) == [0, 0.3333, 0.6667, 1, 1, 1]
    assert list(np.round(fpr, 4)) == [0, 0, 0, 0.3333, 0.6667, 1]


def test_eer_hand_computed():
    # Perfect separation -> 0. Interleaved 0,1,0,1 at 0.1..0.4: at threshold 0.3 one miss of two,
    # one false alarm of two -> EER 0.5.
    assert eer([0, 0, 1, 1], [0.1, 0.2, 0.8, 0.9]) == 0.0
    assert eer([0, 1, 0, 1], [0.1, 0.2, 0.3, 0.4]) == pytest.approx(0.5)
    # Y/P: between (fpr 0, fnr 1/3) and (fpr 1/3, fnr 0) the lines cross at 1/6.
    assert eer(Y, P) == pytest.approx(1 / 6)


def test_tpr_at_fpr_is_not_interpolated():
    assert tpr_at_fpr(Y, P, 0.0) == pytest.approx(2 / 3)
    assert tpr_at_fpr(Y, P, 0.34) == 1.0
    assert tpr_at_fpr(Y, P, 0.01) == pytest.approx(2 / 3)


def test_bands_and_uncertain_rate():
    y = [0, 0, 0, 1, 1, 1]
    p = [0.1, 0.5, 0.7, 0.9, 0.3, 0.6]  # verdicts: real, unc, fake | fake, real, unc
    b = band_report(y, p, 0.35, 0.65)
    assert b.uncertain_rate == pytest.approx(2 / 6)
    assert b.confusion == {
        "real": {"likely_real": 1, "uncertain": 1, "likely_fake": 1},
        "fake": {"likely_real": 1, "uncertain": 1, "likely_fake": 1},
    }
    assert b.decided_accuracy == pytest.approx(0.5)
    assert b.false_alarm_rate == pytest.approx(1 / 3) and b.miss_rate == pytest.approx(1 / 3)


def test_reliability_perfectly_calibrated_bins():
    # Bin (0.1, 0.2]: 10 samples at 0.15 with 1-2 fakes; ECE = weighted |mean score - fraction|.
    y = [1] * 2 + [0] * 8 + [1] * 8 + [0] * 2
    p = [0.15] * 10 + [0.85] * 10
    r = reliability(y, p, n_bins=10)
    assert [b["count"] for b in r.bins] == [10, 10]
    assert r.ece == pytest.approx(0.5 * abs(0.15 - 0.2) + 0.5 * abs(0.85 - 0.8))


def test_summarise_has_every_headline_metric():
    s = summarise(Y, P, 0.35, 0.65)
    for key in ("auc", "eer", "tpr_at_1fpr", "tpr_at_5fpr", "uncertain_rate", "false_alarm_rate", "miss_rate", "bands"):
        assert key in s
    assert (s["n"], s["n_fake"], s["n_real"]) == (6, 3, 3)


def test_rejects_bad_input():
    with pytest.raises(ValueError):
        auc([0, 1], [0.1])
    with pytest.raises(ValueError):
        auc([0, 1], [0.1, float("nan")])


@pytest.mark.skipif(importlib.util.find_spec("sklearn") is None, reason="scikit-learn not installed")
@hsettings(max_examples=40, deadline=None)
@given(st.lists(st.tuples(st.integers(0, 1), st.integers(0, 20)), min_size=4, max_size=60))
def test_auc_matches_sklearn(pairs):
    from sklearn.metrics import roc_auc_score

    y = [a for a, _ in pairs]
    p = [b / 20 for _, b in pairs]  # coarse scores -> many ties
    if len(set(y)) < 2:
        assert math.isnan(auc(y, p))
        return
    assert auc(y, p) == pytest.approx(roc_auc_score(y, p))


@hsettings(max_examples=40, deadline=None)
# Scores on a 1/1000 grid: with arbitrary floats, 1 - 5e-55 == 1.0 creates ties the flip didn't have.
@given(st.lists(st.tuples(st.integers(0, 1), st.integers(0, 1000)), min_size=2, max_size=60))
def test_metric_invariants(pairs):
    y = [a for a, _ in pairs]
    p = [b / 1000 for _, b in pairs]
    fpr, tpr, _ = roc_curve(y, p)
    assert np.all(np.diff(fpr) >= 0) and np.all(np.diff(tpr) >= 0)
    if len(set(y)) == 2:
        assert 0.0 <= auc(y, p) <= 1.0
        assert 0.0 <= eer(y, p) <= 1.0
        # Flipping every score mirrors the AUC.
        assert auc(y, [1 - v for v in p]) == pytest.approx(1 - auc(y, p))
