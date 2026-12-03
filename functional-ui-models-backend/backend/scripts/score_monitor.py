"""C5 helper: benchmark reference histograms, and a drift report without Prometheus.

    # Reference for the image check from a C1 run (scores of real files only, the usual upload):
    python -m scripts.score_monitor reference --scores ../../docs/benchmarks/<date>/image.scores.csv \
        --media image --series ai_generated_image --labels real --out ../data/monitoring-reference.json
    # then MML_MONITORING_REFERENCE_PATH=/path/to/monitoring-reference.json for the API

    python -m scripts.score_monitor report      # this week vs reference, from Redis (MML_REDIS_URL)

``reference`` merges into an existing file, one ``<media_type>:<series>`` entry per call, and
records only the CSV's file *name* as the source (never a local path). It reads the ``score``
and ``label`` columns of a C1 ``*.scores.csv``.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import pathlib
import sys

from app.services import monitoring

SERIES = ("overall", "ai_generated_image", "face_manipulation", "synthetic_speech")
LABELS = {"all": None, "real": "0", "fake": "1"}


def build_reference(scores_csv: pathlib.Path, label: str = "all") -> list[int]:
    wanted = LABELS[label]
    with open(scores_csv, newline="", encoding="utf-8") as fh:
        rows = [r for r in csv.DictReader(fh) if wanted is None or r.get("label") == wanted]
    values = []
    for r in rows:
        v = float(r["score"])
        if not 0.0 <= v <= 1.0 or math.isnan(v):
            raise ValueError("scores must be probabilities in [0, 1]; raw indicators can't be monitored")
        values.append(v)
    if not values:
        raise ValueError(f"{scores_csv.name}: no {label} rows")
    return monitoring.histogram(values)


def cmd_reference(a: argparse.Namespace) -> int:
    out = pathlib.Path(a.out)
    doc = json.loads(out.read_text(encoding="utf-8")) if out.exists() else monitoring.reference_document({}, "")
    key = f"{a.media}:{a.series}"
    doc["series"][key] = build_reference(pathlib.Path(a.scores), a.labels)
    sources = {s for s in str(doc.get("source") or "").split(", ") if s}
    doc["source"] = ", ".join(sorted(sources | {f"{key} <- {pathlib.Path(a.scores).name} ({a.labels})"}))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, indent=2) + "\n", encoding="utf-8")
    print(f"{key}: {sum(doc['series'][key])} scores -> {out}")
    return 0


def _fmt(v: float | None, pct: bool = False) -> str:
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return "–"
    return f"{v * 100:.1f}%" if pct else f"{v:.3f}"


def verdict_for(psi: float) -> str:
    if math.isnan(psi):
        return "not enough data"
    return "stable" if psi < 0.1 else "moderate shift" if psi < 0.25 else "SIGNIFICANT SHIFT"


def cmd_report(a: argparse.Namespace) -> int:
    rows = monitoring.drift_report()
    if not rows:
        print("No scores recorded yet.")
        return 0
    print(f"{'media':<6} {'series':<20} {'n':>6} {'reference':<10} {'PSI':>7}  {'uncertain':>9}  reading")
    worst = 0.0
    for d in rows:
        print(
            f"{d.media_type:<6} {d.series:<20} {d.n:>6} {d.reference:<10} {_fmt(d.psi):>7}  "
            f"{_fmt(d.uncertain_rate, pct=True):>9}  {verdict_for(d.psi)}"
        )
        if not math.isnan(d.psi):
            worst = max(worst, d.psi)
    return 1 if a.fail_above is not None and worst > a.fail_above else 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m scripts.score_monitor", description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    ref = sub.add_parser("reference", help="add a benchmark reference histogram")
    ref.add_argument("--scores", required=True, help="a C1 <target>.scores.csv")
    ref.add_argument("--media", required=True, choices=("image", "audio", "video"))
    ref.add_argument("--series", required=True, choices=SERIES)
    ref.add_argument("--labels", default="all", choices=sorted(LABELS))
    ref.add_argument("--out", required=True)
    rep = sub.add_parser("report", help="this window vs reference, from Redis")
    rep.add_argument("--fail-above", type=float, default=None, help="exit 1 when any PSI exceeds this")
    a = ap.parse_args(argv)
    try:
        return cmd_reference(a) if a.cmd == "reference" else cmd_report(a)
    except (OSError, ValueError, KeyError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
