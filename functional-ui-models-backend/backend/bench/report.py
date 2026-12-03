"""C1 report: per-slice metrics, CSV + JSON + a static HTML page (docs/features/03-evaluation.md).

Outputs (commit them to ``docs/benchmarks/<date>/`` as evidence):
* ``<name>.scores.csv``  one row per sample: file name (not the full path), label, score, seconds, slices;
* ``<name>.summary.json`` every metric, overall and per slice, plus run metadata;
* ``<name>.html``        ROC curve, reliability diagram (C2), confusion matrix at the bands, slice tables.

Charts are inline SVG, computed here: the page needs no JavaScript and no network.
"""

from __future__ import annotations

import csv
import datetime
import json
import math
import pathlib
from collections import defaultdict
from typing import Any

import numpy as np

from bench.metrics import both_classes, percentile, reliability, roc_curve, summarise
from bench.runners import RunStats, Scored

MIN_SLICE = 10  # smaller slices are listed but their metrics are too noisy to show


def compute(
    target: str, scored: list[Scored], stats: RunStats, low: float, high: float, banded: bool, meta: dict[str, Any]
) -> dict[str, Any]:
    y = np.array([s.sample.label for s in scored], dtype=int)
    p = np.array([s.score for s in scored], dtype=float)
    seconds = [s.seconds for s in scored]
    overall = summarise(y, p, low, high) if scored else {"n": 0}
    if not banded:  # raw indicators: the production bands don't apply
        for key in ("bands", "uncertain_rate", "decided_accuracy", "false_alarm_rate", "miss_rate"):
            overall.pop(key, None)

    slices: dict[str, list[dict[str, Any]]] = {}
    keys = sorted({k for s in scored for k in s.group})
    for key in keys:
        groups: dict[str, list[int]] = defaultdict(list)
        for i, s in enumerate(scored):
            groups[s.group.get(key, "(none)")].append(i)
        rows = []
        for value, idx in sorted(groups.items()):
            row: dict[str, Any] = {"value": value, "n": len(idx)}
            if len(idx) >= MIN_SLICE:
                sub = summarise(y[idx], p[idx], low, high)
                row.update({k: sub[k] for k in ("auc", "eer", "tpr_at_5fpr")})
                if banded:
                    row.update({k: sub[k] for k in ("uncertain_rate", "false_alarm_rate", "miss_rate")})
                row["mean_score"] = float(p[idx].mean())
            rows.append(row)
        slices[key] = rows

    roc = roc_curve(y, p) if both_classes(y) else (np.array([0.0]), np.array([0.0]), np.array([0.0]))
    return {
        "target": target,
        "banded": banded,
        "meta": {**meta, "generated": datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds")},
        "overall": overall,
        "latency_s": {
            "p50": percentile(seconds, 50),
            "p95": percentile(seconds, 95),
            "mean": float(np.mean(seconds)) if seconds else float("nan"),
        },
        "peak_rss_mb": round(stats.peak_rss_mb, 1),
        "skipped": stats.skipped,
        "skip_reasons": stats.skip_reasons,
        "reliability": _reliability(y, p) if banded and scored else None,
        "roc": {"fpr": roc[0].tolist(), "tpr": roc[1].tolist()},
        "slices": slices,
    }


def _reliability(y: np.ndarray, p: np.ndarray) -> dict[str, Any]:
    r = reliability(y, p)
    return {"ece": r.ece, "bins": r.bins}


def _clean(obj: Any) -> Any:
    """NaN/inf -> None so the JSON is valid and the HTML shows a dash."""
    if isinstance(obj, float) and not math.isfinite(obj):
        return None
    if isinstance(obj, dict):
        return {k: _clean(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_clean(v) for v in obj]
    return obj


# ------------------------------------------------------------------ charts
W, H, PAD = 320, 320, 36


def _xy(x: float, y: float) -> tuple[float, float]:
    return PAD + x * (W - 2 * PAD), H - PAD - y * (H - 2 * PAD)


def _polyline(xs: list[float], ys: list[float]) -> str:
    return " ".join(f"{a:.1f},{b:.1f}" for a, b in (_xy(x, y) for x, y in zip(xs, ys, strict=True)))


def roc_svg(fpr: list[float], tpr: list[float], auc_value: float | None) -> str:
    x0, y0 = _xy(0, 0)
    x1, y1 = _xy(1, 1)
    label = f"AUC {auc_value:.3f}" if auc_value is not None else "AUC n/a"
    return (
        f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="ROC curve, {label}">'
        f'<rect x="{PAD}" y="{PAD}" width="{W - 2 * PAD}" height="{H - 2 * PAD}" class="frame"/>'
        f'<line x1="{x0}" y1="{y0}" x2="{x1}" y2="{y1}" class="diag"/>'
        f'<polyline points="{_polyline(fpr, tpr)}" class="curve"/>'
        f'<text x="{W / 2}" y="{H - 8}" class="axis">false-alarm rate</text>'
        f'<text x="12" y="{H / 2}" class="axis" transform="rotate(-90 12 {H / 2})">detection rate</text>'
        f'<text x="{W - PAD - 4}" y="{H - PAD - 8}" class="tag" text-anchor="end">{label}</text></svg>'
    )


def reliability_svg(rel: dict[str, Any] | None) -> str:
    if not rel:
        return ""
    bars = []
    for b in rel["bins"]:
        x, _ = _xy(b["lo"], 0)
        x_end, _ = _xy(b["hi"], 0)
        _, top = _xy(0, b["fraction_fake"])
        _, base = _xy(0, 0)
        bars.append(
            f'<rect x="{x + 1:.1f}" y="{top:.1f}" width="{x_end - x - 2:.1f}" height="{base - top:.1f}" class="bar"/>'
        )
    x0, y0 = _xy(0, 0)
    x1, y1 = _xy(1, 1)
    return (
        f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="Reliability diagram, ECE {rel["ece"]:.3f}">'
        f'<rect x="{PAD}" y="{PAD}" width="{W - 2 * PAD}" height="{H - 2 * PAD}" class="frame"/>'
        + "".join(bars)
        + f'<line x1="{x0}" y1="{y0}" x2="{x1}" y2="{y1}" class="diag"/>'
        f'<text x="{W / 2}" y="{H - 8}" class="axis">model score</text>'
        f'<text x="12" y="{H / 2}" class="axis" transform="rotate(-90 12 {H / 2})">fraction actually fake</text>'
        f'<text x="{PAD + 6}" y="{PAD + 16}" class="tag">ECE {rel["ece"]:.3f}</text></svg>'
    )


# ------------------------------------------------------------------ writers
def write(report: dict[str, Any], scored: list[Scored], out_dir: str, name: str) -> dict[str, pathlib.Path]:
    out = pathlib.Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    paths = {"csv": out / f"{name}.scores.csv", "json": out / f"{name}.summary.json", "html": out / f"{name}.html"}

    keys = sorted({k for s in scored for k in s.group})
    with open(paths["csv"], "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["file", "label", "score", "seconds", *keys])
        for s in scored:
            w.writerow(
                [
                    pathlib.Path(s.sample.path).name,
                    s.sample.label,
                    round(s.score, 6),
                    round(s.seconds, 4),
                    *(s.group.get(k, "") for k in keys),
                ]
            )

    clean = _clean(report)
    paths["json"].write_text(json.dumps(clean, indent=2), encoding="utf-8")
    paths["html"].write_text(render_html(clean), encoding="utf-8")
    return paths


def template_env() -> Any:
    """One Jinja environment (autoescaped, shared filters) for every bench report page."""
    from jinja2 import Environment, FileSystemLoader, select_autoescape  # noqa: PLC0415

    env = Environment(
        loader=FileSystemLoader(pathlib.Path(__file__).parent),
        autoescape=select_autoescape(["html", "j2"]),
    )
    env.filters["num"] = lambda v, d=3: "–" if v is None else f"{v:.{d}f}"
    env.filters["pct"] = lambda v: "–" if v is None else f"{v * 100:.1f}%"
    # Signed, for deltas: "+0.012" / "-0.140", so a drop is visible without a colour.
    env.filters["signed"] = lambda v, d=3: "–" if v is None else f"{v:+.{d}f}"
    return env


def render_html(report: dict[str, Any]) -> str:
    template = template_env().get_template("report.html.j2")
    return template.render(
        r=report,
        roc_svg=roc_svg(report["roc"]["fpr"], report["roc"]["tpr"], report["overall"].get("auc")),
        reliability_svg=reliability_svg(report.get("reliability")),
    )
