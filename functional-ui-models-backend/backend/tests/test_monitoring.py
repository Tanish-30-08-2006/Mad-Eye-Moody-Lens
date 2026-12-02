"""C5 score monitoring: what is counted, PSI maths, references, gauges, privacy, the CLI."""

from __future__ import annotations

import csv
import json
import math
import re
from datetime import date, timedelta

import pytest
from prometheus_client import generate_latest

from app.core.config import settings
from app.core.redis import get_redis
from app.schemas import AnalysisResult, ModelScore
from app.services import monitoring
from scripts import score_monitor
from tests.conftest import png_bytes

TODAY = date(2026, 11, 21)


def _result(p: float, media: str = "image", verdict: str | None = None, checks: dict | None = None) -> AnalysisResult:
    verdict = verdict or ("likely_fake" if p >= 0.65 else "likely_real" if p <= 0.35 else "uncertain")
    scores = [ModelScore(model="m", task=t, fake_probability=v) for t, v in (checks or {}).items()]
    return AnalysisResult.model_construct(media_type=media, verdict=verdict, fake_probability=p, scores=scores)


def _fill(day: date, values: list[float], media: str = "image") -> None:
    for p in values:
        monitoring.record(_result(p, media), today=day)


@pytest.fixture(autouse=True)
def frozen_today(monkeypatch):
    monkeypatch.setattr(monitoring, "_today", lambda: TODAY)
    monkeypatch.setattr(settings, "monitoring_min_samples", 20)


# ------------------------------------------------------------------ maths
@pytest.mark.parametrize(("p", "b"), [(0.0, 0), (0.0499, 0), (0.05, 1), (0.5, 10), (0.999, 19), (1.0, 19), (-0.1, 0)])
def test_bins(p, b):
    assert monitoring.bin_of(p) == b


def test_psi():
    assert monitoring.psi([10, 10], [20, 20]) == pytest.approx(0.0)  # same shape, any scale
    # Hand-computed: e = (0.5, 0.5), a = (0.9, 0.1): 0.4 ln 1.8 + (-0.4) ln 0.2
    assert monitoring.psi([1, 1], [9, 1]) == pytest.approx(0.4 * math.log(1.8) - 0.4 * math.log(0.2))
    assert monitoring.psi([1, 0], [0, 1]) > 10  # disjoint: huge, but finite thanks to smoothing
    assert math.isnan(monitoring.psi([0, 0], [1, 1]))
    with pytest.raises(ValueError):
        monitoring.psi([1], [1, 2])


# ------------------------------------------------------------------ recording
def test_a_real_analysis_is_counted_and_nothing_else_is_kept(client):
    assert client.post("/api/v1/analyze/image", files={"file": ("p.png", png_bytes(), "image/png")}).status_code == 200
    r = get_redis()
    day = monitoring._today().isoformat()
    keys = sorted(r.scan_iter(match="mon:*"))
    assert keys == [f"mon:{day}:image:{s}" for s in ("ai_generated_image", "face_manipulation", "overall")]
    # Stub scores: image 0.9 (bin 18), face 0.8 (bin 16); overall = max = 0.9, likely_fake.
    overall = r.hgetall(f"mon:{day}:image:overall")
    latency = {k: v for k, v in overall.items() if k.startswith("l:")}
    assert {k: v for k, v in overall.items() if not k.startswith("l:")} == {"b18": "1", "v:likely_fake": "1"}
    assert list(latency.values()) == ["1"]  # E6: one latency bucket counted
    assert r.hgetall(f"mon:{day}:image:face_manipulation") == {"b16": "1"}
    assert 0 < r.ttl(f"mon:{day}:image:overall") <= settings.monitoring_retention_days * 86_400


def test_only_bin_and_verdict_counters_exist(client):
    for _ in range(3):
        client.post("/api/v1/analyze/image", files={"file": ("p.png", png_bytes(), "image/png")})
    r = get_redis()
    for key in r.scan_iter(match="mon:*"):
        assert re.fullmatch(r"mon:\d{4}-\d{2}-\d{2}:(image|audio|video):[a-z_]+", key)
        for field in r.hgetall(key):
            assert re.fullmatch(r"b\d\d|v:(likely_real|uncertain|likely_fake)|l:\d", field), field


def test_disabled_or_broken_redis_never_fails(monkeypatch):
    monkeypatch.setattr(settings, "monitoring_enabled", False)
    monitoring.record(_result(0.5))
    assert list(get_redis().scan_iter(match="mon:*")) == []
    monkeypatch.setattr(settings, "monitoring_enabled", True)

    def boom():  # noqa: ANN202
        raise ConnectionError("redis down")

    monkeypatch.setattr(monitoring, "get_redis", boom)
    monitoring.record(_result(0.5))  # logged, not raised


def test_window_sums_days_and_checks():
    _fill(TODAY, [0.1, 0.9])
    _fill(TODAY - timedelta(days=6), [0.5])
    _fill(TODAY - timedelta(days=7), [0.5])  # outside a 7-day window
    w = monitoring.window("image", "overall", TODAY, 7)
    assert w.n == 3 and w.bins[2] == 1 and w.bins[18] == 1 and w.bins[10] == 1
    assert w.verdicts == {"likely_real": 1, "uncertain": 1, "likely_fake": 1}
    assert w.uncertain_rate == pytest.approx(1 / 3)
    assert monitoring.window("audio", "overall", TODAY, 7).uncertain_rate is None


# ------------------------------------------------------------------ drift
def test_trailing_reference_detects_a_shift():
    for i in range(7, 35, 3):  # four quiet weeks: mostly clear real files
        _fill(TODAY - timedelta(days=i), [0.1] * 8 + [0.9] * 2)
    _fill(TODAY, [0.1] * 10 + [0.5] * 15)  # this week: a pile of "uncertain"
    (d,) = monitoring.drift_report()
    assert (d.media_type, d.series, d.reference) == ("image", "overall", "trailing")
    assert d.n == 25 and d.psi > 0.25 and d.uncertain_rate == pytest.approx(0.6)


def test_stable_week_is_quiet_and_small_samples_are_nan():
    for i in range(7, 35, 3):
        _fill(TODAY - timedelta(days=i), [0.1] * 8 + [0.9] * 2)
    _fill(TODAY, [0.1] * 16 + [0.9] * 4)
    assert monitoring.drift_report()[0].psi < 0.05
    get_redis().delete(f"mon:{TODAY.isoformat()}:image:overall")
    _fill(TODAY, [0.9] * 5)  # 5 < min samples
    assert math.isnan(monitoring.drift_report()[0].psi)


def test_benchmark_reference_wins_over_trailing(tmp_path, monkeypatch):
    ref = tmp_path / "ref.json"
    bins = [0] * 20
    bins[18] = 100  # the benchmark saw only confident fakes
    ref.write_text(json.dumps(monitoring.reference_document({"image:overall": bins}, "x")))
    monkeypatch.setattr(settings, "monitoring_reference_path", str(ref))
    _fill(TODAY, [0.1] * 30)
    (d,) = monitoring.drift_report()
    assert d.reference == "benchmark" and d.psi > 1
    ref.write_text("{broken")
    assert monitoring.load_reference() == {}
    ref.write_text(json.dumps({"series": {"image:overall": [1, 2]}}))  # wrong bin count: ignored
    assert monitoring.load_reference() == {}


def test_series_outside_retention_are_not_reported(monkeypatch):
    _fill(TODAY - timedelta(days=40), [0.5] * 30)
    assert monitoring.series_seen() == []


def test_gauges_come_from_the_day_counts(client):
    for i in range(7, 35, 3):
        _fill(TODAY - timedelta(days=i), [0.1] * 8 + [0.9] * 2)
    _fill(TODAY, [0.5] * 25)
    body = client.get("/api/v1/metrics").text
    assert re.search(r'mml_score_psi\{media_type="image",reference="trailing",series="overall"\} \d', body)
    assert 'mml_uncertain_rate{media_type="image"} 1.0' in body
    assert 'mml_scored_window{media_type="image",series="overall"} 25.0' in body
    for key in get_redis().scan_iter(match="mon:*"):
        get_redis().delete(key)
    assert "mml_score_psi{" not in client.get("/api/v1/metrics").text  # cleared, not frozen


def test_metrics_survive_a_monitoring_failure(client, monkeypatch):
    def boom(today=None):  # noqa: ANN001, ANN202
        raise RuntimeError("redis down")

    monkeypatch.setattr(monitoring, "refresh_gauges", boom)
    r = client.get("/api/v1/metrics")
    assert r.status_code == 200 and "mml_http_requests_total" in r.text
    assert generate_latest()  # the registry itself is intact


# ------------------------------------------------------------------ CLI
def _scores_csv(path, rows):
    with open(path, "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["file", "label", "score", "seconds"])
        w.writerows(rows)
    return path


def test_reference_command_merges_series_and_keeps_names_only(tmp_path, capsys):
    scores = _scores_csv(tmp_path / "image.scores.csv", [("a.png", 0, 0.1), ("b.png", 0, 0.12), ("c.png", 1, 0.9)])
    out = tmp_path / "ref" / "monitoring.json"
    base = ["reference", "--scores", str(scores), "--out", str(out)]
    assert score_monitor.main([*base, "--media", "image", "--series", "overall", "--labels", "real"]) == 0
    assert score_monitor.main([*base, "--media", "image", "--series", "ai_generated_image"]) == 0
    doc = json.loads(out.read_text())
    assert sum(doc["series"]["image:overall"]) == 2 and doc["series"]["image:overall"][2] == 2
    assert sum(doc["series"]["image:ai_generated_image"]) == 3
    assert str(tmp_path) not in out.read_text() and "image.scores.csv" in doc["source"]
    assert monitoring.load_reference(str(out)).keys() == {"image:overall", "image:ai_generated_image"}

    raw = _scores_csv(tmp_path / "ela.scores.csv", [("a.png", 0, 3.7)])
    assert score_monitor.main(["reference", "--scores", str(raw), "--out", str(out), "--media", "image",
                               "--series", "overall"]) == 2  # fmt: skip
    assert "raw indicators" in capsys.readouterr().err


def test_report_command(capsys):
    assert score_monitor.main(["report"]) == 0
    assert "No scores recorded yet" in capsys.readouterr().out
    for i in range(7, 35, 3):
        _fill(TODAY - timedelta(days=i), [0.1] * 10)
    _fill(TODAY, [0.9] * 25)
    assert score_monitor.main(["report", "--fail-above", "0.25"]) == 1
    out = capsys.readouterr().out
    assert "SIGNIFICANT SHIFT" in out and "trailing" in out and "100.0%" not in out
