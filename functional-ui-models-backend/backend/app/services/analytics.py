"""E6. Privacy-preserving daily analytics (docs/features/05-platform.md).

Per UTC day and media type: how many analyses, the verdict split and latency percentiles.
**No per-user rows, no IPs, no ids**: the inputs are C5's day counters (``monitoring``) and the
output is one ``daily_stats`` row per (day, media type).

Flow: workers count into Redis as they finish (``monitoring.record``); the hourly maintenance
sweep calls ``rollup()`` for yesterday and today (today's row is partial and overwritten each
hour, yesterday's becomes final after midnight), and drops rows older than
``MML_ANALYTICS_RETENTION_DAYS`` (400). So the numbers survive Redis's 35-day expiry.

Percentiles come from fixed latency buckets (``monitoring.LATENCY_EDGES_MS``) and are reported as
the bucket's upper edge ("p95 <= 5 s"): honest about the resolution, and nothing finer is stored.
Cached results (D2) aren't counted, the same rule as C5: they cost no analysis.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select

from app.core.config import settings
from app.db.models import DailyStat
from app.db.session import session_scope
from app.services import monitoring

MEDIA = ("image", "audio", "video")


def _today() -> date:
    return datetime.now(UTC).date()


def percentile_ms(latency: list[int], q: float) -> int | None:
    """Upper edge (ms) of the bucket holding the q-th percentile; None without data or if open-ended."""
    total = sum(latency)
    if total == 0:
        return None
    rank, seen = q * total, 0
    for i, count in enumerate(latency):
        seen += count
        if seen >= rank and count:
            return monitoring.LATENCY_EDGES_MS[i] if i < len(monitoring.LATENCY_EDGES_MS) else None
    return None


def rollup(days: list[date] | None = None) -> int:
    """Copy the Redis day counters into ``daily_stats`` (upsert); returns rows written."""
    today = _today()
    written = 0
    with session_scope() as s:
        for day in days or [today - timedelta(days=1), today]:
            for media in MEDIA:
                counts = monitoring.day_counts(day, media)
                if counts["analyses"] == 0:
                    continue
                row = s.get(DailyStat, (day, media)) or DailyStat(day=day, media_type=media)
                row.analyses = counts["analyses"]
                row.likely_real = counts["verdicts"]["likely_real"]
                row.uncertain = counts["verdicts"]["uncertain"]
                row.likely_fake = counts["verdicts"]["likely_fake"]
                row.latency = counts["latency"]
                row.updated_at = datetime.now(UTC)
                s.merge(row)
                written += 1
        cutoff = today - timedelta(days=settings.analytics_retention_days)
        s.execute(delete(DailyStat).where(DailyStat.day < cutoff))
    return written


def daily(days: int = 30) -> list[dict[str, Any]]:
    """Newest first: one entry per (day, media type) with counts and latency percentiles."""
    since = _today() - timedelta(days=max(1, min(days, settings.analytics_retention_days)) - 1)
    with session_scope() as s:
        rows = s.scalars(
            select(DailyStat).where(DailyStat.day >= since).order_by(DailyStat.day.desc(), DailyStat.media_type)
        )
        return [
            {
                "day": r.day,
                "media_type": r.media_type,
                "analyses": r.analyses,
                "likely_real": r.likely_real,
                "uncertain": r.uncertain,
                "likely_fake": r.likely_fake,
                "p50_ms": percentile_ms(list(r.latency or []), 0.50),
                "p95_ms": percentile_ms(list(r.latency or []), 0.95),
            }
            for r in rows
        ]
