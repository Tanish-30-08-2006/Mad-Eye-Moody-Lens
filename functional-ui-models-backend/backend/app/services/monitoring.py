"""C5. Privacy-preserving score monitoring and drift alarms (docs/features/03-evaluation.md).

Why: when a new generator becomes popular, the distribution of scores shifts before anyone
reports a miss. This module keeps just enough to see that shift, and nothing per request.

What is stored (Redis, one hash per UTC day, series and media type)::

    mon:<YYYY-MM-DD>:<media_type>:<series>   b00..b19 -> count    (20 bins of width 0.05)
                                             v:<verdict> -> count (series "overall" only)
                                             l:<0..8> -> count    (E6 latency buckets, "overall")

``series`` is ``overall`` (the verdict score) or a task string (``face_manipulation``, ...).
Counts only: no analysis ids, no times finer than a day, no client anything. Keys expire after
``MML_MONITORING_RETENTION_DAYS`` (35), so the store can never grow into a log.

What is computed (by the API at each ``/metrics`` scrape, from those counts):
* ``mml_score_psi{media_type, series, reference}``: population stability index between the
  last ``MML_MONITORING_WINDOW_DAYS`` (7) and a reference histogram, which is
    - ``benchmark``: the C1 run's scores (``MML_MONITORING_REFERENCE_PATH``, written by
      ``python -m scripts.score_monitor reference``), or
    - ``trailing``: the 4 weeks before the window, when no benchmark reference exists.
  Rule of thumb: < 0.1 stable, 0.1-0.25 moderate shift, > 0.25 significant (alert).
* ``mml_uncertain_rate{media_type}`` and ``mml_scored_window{media_type, series}``.
Windows with fewer than ``MML_MONITORING_MIN_SAMPLES`` scores report NaN, not a noisy number.

Workers write (``record``); the API only reads, so it still imports no model code. A Redis
failure is logged and ignored: monitoring never fails an analysis or a scrape.
"""

from __future__ import annotations

import json
import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any, cast

from app.core.config import settings
from app.core.logging import get_logger
from app.core.redis import get_redis
from app.schemas import AnalysisResult

log = get_logger(__name__)

N_BINS = 20
OVERALL = "overall"
# E6: processing-time buckets (upper edges, ms) for daily latency percentiles; the last is open.
LATENCY_EDGES_MS = (250, 500, 1000, 2000, 5000, 10_000, 20_000, 60_000)
VERDICT_FIELDS = ("likely_real", "uncertain", "likely_fake")
TRAILING_DAYS = 28
PSI_EPS = 1e-4  # smoothing: an empty bin on one side must not make PSI infinite


def bin_of(p: float) -> int:
    """0.0-0.05 -> 0, ..., 0.95-1.0 -> 19 (1.0 itself in the top bin)."""
    return min(N_BINS - 1, max(0, int(float(p) * N_BINS)))


def latency_bucket(ms: float | int | None) -> int:
    """Index into LATENCY_EDGES_MS (len(edges) = slower than the last edge)."""
    value = float(ms or 0)
    for i, edge in enumerate(LATENCY_EDGES_MS):
        if value <= edge:
            return i
    return len(LATENCY_EDGES_MS)


def day_counts(day: date, media_type: str) -> dict[str, Any]:
    """E6: one day's aggregate for a media type, from the overall hash (counts only)."""
    raw = cast(dict[str, str], get_redis().hgetall(_key(day, media_type, OVERALL)) or {})
    verdicts = {v: int(raw.get(f"v:{v}", 0)) for v in VERDICT_FIELDS}
    latency = [int(raw.get(f"l:{i}", 0)) for i in range(len(LATENCY_EDGES_MS) + 1)]
    return {"analyses": sum(verdicts.values()), "verdicts": verdicts, "latency": latency}


def _key(day: date, media_type: str, series: str) -> str:
    return f"mon:{day.isoformat()}:{media_type}:{series}"


def _today() -> date:
    return datetime.now(UTC).date()


# ------------------------------------------------------------------ write (workers)
def record(result: AnalysisResult, today: date | None = None) -> None:
    """Count one finished analysis: its overall score + verdict, and each check's score."""
    if not settings.monitoring_enabled:
        return
    day = today or _today()
    ttl = settings.monitoring_retention_days * 86_400
    try:
        pipe = get_redis().pipeline()
        overall = _key(day, result.media_type, OVERALL)
        pipe.hincrby(overall, f"b{bin_of(result.fake_probability):02d}", 1)
        pipe.hincrby(overall, f"v:{result.verdict}", 1)
        # E6 analytics; getattr: a result without timing must not lose its score counts.
        pipe.hincrby(overall, f"l:{latency_bucket(getattr(result, 'processing_ms', None))}", 1)
        pipe.expire(overall, ttl)
        for score in result.scores:
            key = _key(day, result.media_type, score.task)
            pipe.hincrby(key, f"b{bin_of(score.fake_probability):02d}", 1)
            pipe.expire(key, ttl)
        pipe.execute()
    except Exception:  # noqa: BLE001 - monitoring is best effort by design
        log.warning("monitoring_record_failed", exc_info=True)


# ------------------------------------------------------------------ read
@dataclass
class Window:
    bins: list[int]
    verdicts: dict[str, int]

    @property
    def n(self) -> int:
        return sum(self.bins)

    @property
    def uncertain_rate(self) -> float | None:
        total = sum(self.verdicts.values())
        return self.verdicts.get("uncertain", 0) / total if total else None


def window(media_type: str, series: str, start: date, days: int) -> Window:
    """Sum the daily hashes for ``days`` days ending on ``start`` (inclusive)."""
    pipe = get_redis().pipeline()
    for i in range(days):
        pipe.hgetall(_key(start - timedelta(days=i), media_type, series))
    bins, verdicts = [0] * N_BINS, dict.fromkeys(VERDICT_FIELDS, 0)
    for raw in cast(list[dict[str, str]], pipe.execute()):
        for field, value in (raw or {}).items():
            if field.startswith("b") and field[1:].isdigit() and int(field[1:]) < N_BINS:
                bins[int(field[1:])] += int(value)
            elif field.startswith("v:") and field[2:] in verdicts:
                verdicts[field[2:]] += int(value)
    return Window(bins, verdicts)


def series_seen(days: int | None = None) -> list[tuple[str, str]]:
    """(media_type, series) pairs with any data in the retention period (a SCAN, no KEYS)."""
    found: set[tuple[str, str]] = set()
    cutoff = _today() - timedelta(days=(days or settings.monitoring_retention_days) - 1)
    for key in get_redis().scan_iter(match="mon:*", count=500):
        parts = str(key).split(":")
        if len(parts) == 4 and parts[1] >= cutoff.isoformat():
            found.add((parts[2], parts[3]))
    return sorted(found)


# ------------------------------------------------------------------ drift
def psi(expected: Sequence[float], actual: Sequence[float]) -> float:
    """Population stability index: sum (a - e) * ln(a / e) over bins of the two distributions."""
    if len(expected) != len(actual):
        raise ValueError("histograms must have the same bins")
    te, ta = float(sum(expected)), float(sum(actual))
    if te <= 0 or ta <= 0:
        return float("nan")
    total = 0.0
    for e, a in zip(expected, actual, strict=True):
        pe, pa = max(e / te, PSI_EPS), max(a / ta, PSI_EPS)
        total += (pa - pe) * math.log(pa / pe)
    return total


def load_reference(path: str | None = None) -> dict[str, list[float]]:
    """``{"<media_type>:<series>": [20 counts]}`` from the benchmark reference file, or {}."""
    path = path if path is not None else settings.monitoring_reference_path
    if not path:
        return {}
    try:
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
    except (OSError, ValueError):
        log.warning("monitoring_reference_unreadable")
        return {}
    series = data.get("series") if isinstance(data, dict) else None
    if not isinstance(series, dict):
        return {}
    return {
        k: [float(x) for x in v]
        for k, v in series.items()
        if isinstance(v, list) and len(v) == N_BINS and all(isinstance(x, int | float) and x >= 0 for x in v)
    }


@dataclass
class Drift:
    media_type: str
    series: str
    n: int
    reference: str  # benchmark | trailing | none
    psi: float  # NaN when either side is below the minimum sample count
    uncertain_rate: float | None


def drift_report(today: date | None = None, reference: dict[str, list[float]] | None = None) -> list[Drift]:
    end = today or _today()
    days = settings.monitoring_window_days
    ref = load_reference() if reference is None else reference
    out = []
    for media_type, series in series_seen():
        current = window(media_type, series, end, days)
        name, expected = "none", None
        if f"{media_type}:{series}" in ref:
            name, expected = "benchmark", ref[f"{media_type}:{series}"]
        else:
            trailing = window(media_type, series, end - timedelta(days=days), TRAILING_DAYS)
            if trailing.n >= settings.monitoring_min_samples:
                name, expected = "trailing", [float(b) for b in trailing.bins]
        enough = current.n >= settings.monitoring_min_samples and expected is not None
        value = psi(expected, current.bins) if enough and expected is not None else float("nan")
        out.append(
            Drift(
                media_type=media_type,
                series=series,
                n=current.n,
                reference=name,
                psi=value,
                uncertain_rate=current.uncertain_rate if series == OVERALL else None,
            )
        )
    return out


def refresh_gauges(today: date | None = None) -> None:
    """Called from GET /metrics: recompute the C5 gauges from the stored day counts."""
    from app.core.metrics import SCORE_PSI, SCORED_WINDOW, UNCERTAIN_RATE  # noqa: PLC0415

    if not settings.monitoring_enabled:
        return
    for gauge in (SCORE_PSI, SCORED_WINDOW, UNCERTAIN_RATE):
        gauge.clear()  # a series that aged out of retention must disappear, not freeze
    for d in drift_report(today):
        SCORE_PSI.labels(d.media_type, d.series, d.reference).set(d.psi)
        SCORED_WINDOW.labels(d.media_type, d.series).set(d.n)
        if d.series == OVERALL:
            rate = d.uncertain_rate
            UNCERTAIN_RATE.labels(d.media_type).set(rate if rate is not None else float("nan"))


# ------------------------------------------------------------------ reference files
def histogram(scores: Iterable[float]) -> list[int]:
    bins = [0] * N_BINS
    for p in scores:
        bins[bin_of(p)] += 1
    return bins


def reference_document(series: dict[str, list[int]], source: str) -> dict[str, Any]:
    return {"version": 1, "bins": N_BINS, "source": source, "series": series}
