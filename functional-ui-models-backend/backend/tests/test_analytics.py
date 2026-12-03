"""E6 daily analytics: latency buckets, rollup into daily_stats, retention."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.db.models import DailyStat
from app.db.session import session_scope
from app.schemas import AnalysisResult
from app.services import analytics, monitoring
from tests.conftest import png_bytes

TODAY = date(2026, 11, 21)


@pytest.fixture(autouse=True)
def frozen(monkeypatch):
    monkeypatch.setattr(monitoring, "_today", lambda: TODAY)
    monkeypatch.setattr(analytics, "_today", lambda: TODAY)


def _record(day: date, p: float, ms: int, media: str = "image") -> None:
    verdict = "likely_fake" if p >= 0.65 else "likely_real" if p <= 0.35 else "uncertain"
    result = AnalysisResult.model_construct(
        media_type=media, verdict=verdict, fake_probability=p, scores=[], processing_ms=ms
    )
    monitoring.record(result, today=day)


@pytest.mark.parametrize(("ms", "bucket"), [(0, 0), (250, 0), (251, 1), (999, 2), (60_000, 7), (60_001, 8), (None, 0)])
def test_latency_buckets(ms, bucket):
    assert monitoring.latency_bucket(ms) == bucket


def test_percentiles_are_bucket_edges():
    assert analytics.percentile_ms([0] * 9, 0.5) is None
    assert analytics.percentile_ms([1, 1, 1, 1, 0, 0, 0, 0, 0], 0.5) == 500  # 2 of 4 within <= 500 ms
    assert analytics.percentile_ms([1, 1, 1, 1, 0, 0, 0, 0, 0], 0.95) == 2000
    assert analytics.percentile_ms([0, 0, 0, 0, 0, 0, 0, 0, 3], 0.5) is None  # slower than 60 s: open bucket


def test_rollup_from_real_analyses_is_idempotent(client):
    for _ in range(2):  # identical bytes: the second is a cache hit and isn't counted (no analysis ran)
        assert (
            client.post("/api/v1/analyze/image", files={"file": ("p.png", png_bytes(), "image/png")}).status_code == 200
        )
    assert analytics.rollup() == 1
    assert analytics.rollup() == 1  # hourly re-runs overwrite, never double count
    (row,) = analytics.daily()
    assert row["day"] == TODAY and row["media_type"] == "image"
    assert (row["analyses"], row["likely_fake"], row["likely_real"], row["uncertain"]) == (1, 1, 0, 0)
    assert row["p50_ms"] is not None


def test_daily_rows_order_window_and_retention(monkeypatch):
    _record(TODAY, 0.1, 400)
    _record(TODAY, 0.5, 1500)
    _record(TODAY, 0.9, 4000, media="audio")
    _record(TODAY - timedelta(days=1), 0.9, 100)
    analytics.rollup()
    rows = analytics.daily(7)
    assert [(r["day"], r["media_type"]) for r in rows] == [
        (TODAY, "audio"),
        (TODAY, "image"),
        (TODAY - timedelta(days=1), "image"),
    ]
    image_today = rows[1]
    assert (image_today["analyses"], image_today["likely_real"], image_today["uncertain"]) == (2, 1, 1)
    assert (image_today["p50_ms"], image_today["p95_ms"]) == (500, 2000)
    assert len(analytics.daily(1)) == 2  # today only

    with session_scope() as s:
        s.add(
            DailyStat(
                day=TODAY - timedelta(days=500),
                media_type="video",
                analyses=1,
                latency=[1],
                updated_at=datetime.now(UTC),
            )
        )
    monkeypatch.setattr(settings, "analytics_retention_days", 400)
    analytics.rollup()
    with session_scope() as s:
        assert all(r.day >= TODAY - timedelta(days=400) for r in s.scalars(select(DailyStat)))


def test_the_table_can_only_hold_counts():
    columns = set(DailyStat.__table__.columns.keys())
    assert columns == {
        "day",
        "media_type",
        "analyses",
        "likely_real",
        "uncertain",
        "likely_fake",
        "latency",
        "updated_at",
    }


def test_maintenance_sweep_rolls_up(client):
    from app.worker.tasks import purge_expired

    _record(TODAY, 0.2, 300, media="video")
    assert purge_expired()["analytics_rows"] == 1
