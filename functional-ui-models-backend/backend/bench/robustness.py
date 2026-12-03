"""C3 robustness suite: how far do scores move when a file is degraded? (docs/features/03-evaluation.md)

    python -m bench --target image --data ../data/genimage --perturb default --out ../docs/benchmarks/<date>
    python -m bench --target audio --adapter asvspoof --data ../data/asvspoof --limit 200 --perturb mp3-64k,phone-band
    python -m bench --target face --data ../data/faces --limit 100 --adversarial      # FGSM/PGD, report only

Every sample is scored clean and then once per perturbation (``bench.perturb``) with the
**same production scorer** as C1 (``bench.runners.scorer_for``), so the numbers describe the
code that ships. Per perturbation the report gives:

* **AUC** on the degraded copies next to the clean AUC *on the same samples* (ΔAUC);
* **score stability**: mean and 95th-percentile |Δp|, plus the signed mean (negative = the
  degradation pushes scores towards "real", which is the dangerous direction for a fake);
* at the production bands (model probabilities only): the **verdict flip rate**, the
  **evasion rate** (fakes called ``likely_fake`` clean, no longer after) and the **new
  false-alarm rate** (reals not ``likely_fake`` clean, flagged after);
* **lost** samples: scored clean but not after (e.g. the face detector no longer finds the
  face after a downscale). That is a robustness finding too, so it is counted, not hidden.

Privacy and disk: degraded copies live in a private temp directory and each is deleted as
soon as it is scored. The CSV holds file *names* only, like the C1 scores file.
"""

from __future__ import annotations

import csv
import html
import json
import os
import pathlib
import tempfile
from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from bench.datasets import Sample
from bench.metrics import auc, both_classes, percentile, summarise
from bench.perturb import Perturbation, modality_of
from bench.runners import RunStats, Scored, Skip, image_slices, peak_rss_mb, scorer_for

VERDICTS = ("likely_real", "uncertain", "likely_fake")


@dataclass
class Pair:
    """One sample scored clean and after one perturbation."""

    sample: Sample
    perturbation: str
    clean: float
    perturbed: float


@dataclass
class RobustnessRun:
    clean: list[Scored]
    pairs: list[Pair]
    # perturbation -> reason -> count: scored clean, but not after this perturbation.
    lost: dict[str, dict[str, int]] = field(default_factory=dict)
    # perturbation -> count of samples it was attempted on (its modality matched).
    attempted: dict[str, int] = field(default_factory=dict)
    stats: RunStats = field(default_factory=RunStats)


def _score(fn: Callable[[str], float], path: str) -> float | str:
    """The score, or the skip reason as a string (the same accounting as ``runners.run``)."""
    try:
        value = float(fn(path))
    except Skip as exc:
        return str(exc)
    except Exception as exc:  # noqa: BLE001 - one bad file must not end a long run
        return type(exc).__name__
    if not np.isfinite(value):
        return "non-finite score"
    return value


def run(
    target: str,
    samples: Iterable[Sample],
    perturbations: list[Perturbation],
    scorer: Callable[[str], float] | None = None,
    progress: Callable[[int], None] | None = None,
    workdir: str | None = None,
) -> RobustnessRun:
    import time  # noqa: PLC0415

    fn = scorer or scorer_for(target)
    result = RobustnessRun(clean=[], pairs=[])
    lost: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    attempted: dict[str, int] = defaultdict(int)
    with tempfile.TemporaryDirectory(prefix="mml-c3-", dir=workdir) as tmp:
        for i, sample in enumerate(samples):
            t0 = time.perf_counter()
            clean = _score(fn, sample.path)
            if isinstance(clean, str):
                result.stats.skipped += 1
                result.stats.skip_reasons[clean] = result.stats.skip_reasons.get(clean, 0) + 1
                continue
            group = dict(sample.group)
            modality = modality_of(sample.path)
            if modality == "image":
                group = {**image_slices(sample.path), **group}
            result.clean.append(Scored(sample, clean, time.perf_counter() - t0, group))
            for pert in perturbations:
                if pert.modality != modality:
                    continue
                attempted[pert.name] += 1
                copy: str | None = None
                try:
                    copy = pert.apply(sample.path, tmp)
                    after = _score(fn, copy)
                except Exception as exc:  # noqa: BLE001 - a codec failure is one lost sample
                    after = f"perturbation failed ({type(exc).__name__})"
                finally:
                    if copy and os.path.exists(copy):
                        os.remove(copy)  # never let degraded copies pile up on the laptop disk
                if isinstance(after, str):
                    lost[pert.name][after] += 1
                else:
                    result.pairs.append(Pair(sample, pert.name, clean, after))
            if progress:
                progress(i + 1)
    result.lost = {k: dict(v) for k, v in lost.items()}
    result.attempted = dict(attempted)
    result.stats.peak_rss_mb = peak_rss_mb()
    return result


# ------------------------------------------------------------------ metrics
def verdicts(p: np.ndarray, low: float, high: float) -> np.ndarray:
    """Production bands (CLAUDE.md): <= low likely_real, >= high likely_fake, else uncertain."""
    return np.where(p >= high, "likely_fake", np.where(p <= low, "likely_real", "uncertain"))


def _rate(num: int, den: int) -> float | None:
    return num / den if den else None


def perturbation_row(
    pert: Perturbation, pairs: list[Pair], lost: dict[str, int], attempted: int, low: float, high: float, banded: bool
) -> dict[str, Any]:
    row: dict[str, Any] = {
        "perturbation": pert.name,
        "family": pert.family,
        "description": pert.description,
        "attempted": attempted,
        "n": len(pairs),
        "lost": sum(lost.values()),
        "lost_reasons": lost,
    }
    if not pairs:
        return row
    y = np.array([q.sample.label for q in pairs], dtype=int)
    c = np.array([q.clean for q in pairs], dtype=float)
    p = np.array([q.perturbed for q in pairs], dtype=float)
    d = p - c
    row.update(
        {
            "n_fake": int(y.sum()),
            "n_real": int((1 - y).sum()),
            "auc_clean": auc(y, c) if both_classes(y) else None,
            "auc": auc(y, p) if both_classes(y) else None,
            "mean_abs_delta": float(np.abs(d).mean()),
            "p95_abs_delta": percentile(np.abs(d), 95),
            "mean_delta": float(d.mean()),
            "mean_delta_fake": float(d[y == 1].mean()) if (y == 1).any() else None,
            "mean_delta_real": float(d[y == 0].mean()) if (y == 0).any() else None,
        }
    )
    if row["auc"] is not None and row["auc_clean"] is not None:
        row["delta_auc"] = row["auc"] - row["auc_clean"]
    if banded:
        vc, vp = verdicts(c, low, high), verdicts(p, low, high)
        caught = (y == 1) & (vc == "likely_fake")
        clear = (y == 0) & (vc != "likely_fake")
        row.update(
            {
                "flip_rate": float((vc != vp).mean()),
                "evasion_rate": _rate(int((caught & (vp != "likely_fake")).sum()), int(caught.sum())),
                "n_fake_caught_clean": int(caught.sum()),
                "new_false_alarm_rate": _rate(int((clear & (vp == "likely_fake")).sum()), int(clear.sum())),
                "n_real_clear_clean": int(clear.sum()),
                "uncertain_rate": float((vp == "uncertain").mean()),
                "uncertain_rate_clean": float((vc == "uncertain").mean()),
            }
        )
    return row


def compute(
    target: str,
    result: RobustnessRun,
    perturbations: list[Perturbation],
    low: float,
    high: float,
    banded: bool,
    meta: dict[str, Any],
) -> dict[str, Any]:
    import datetime  # noqa: PLC0415

    y = np.array([s.sample.label for s in result.clean], dtype=int)
    p = np.array([s.score for s in result.clean], dtype=float)
    clean = summarise(y, p, low, high) if result.clean else {"n": 0}
    by_name: dict[str, list[Pair]] = defaultdict(list)
    for q in result.pairs:
        by_name[q.perturbation].append(q)
    rows = [
        perturbation_row(
            pert, by_name[pert.name], result.lost.get(pert.name, {}), result.attempted.get(pert.name, 0),
            low, high, banded,
        )
        for pert in perturbations
        if result.attempted.get(pert.name)
    ]  # fmt: skip
    ranked = [r for r in rows if r.get("delta_auc") is not None]
    worst = min(ranked, key=lambda r: r["delta_auc"])["perturbation"] if ranked else None
    unstable = max(rows, key=lambda r: r.get("mean_abs_delta", -1.0))["perturbation"] if rows else None
    return {
        "target": target,
        "banded": banded,
        "meta": {**meta, "generated": datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds")},
        "clean": {k: v for k, v in clean.items() if k != "bands"},
        "skipped": result.stats.skipped,
        "skip_reasons": result.stats.skip_reasons,
        "peak_rss_mb": round(result.stats.peak_rss_mb, 1),
        "rows": rows,
        "worst_auc": worst,
        "least_stable": unstable,
        "not_applicable": [x.name for x in perturbations if not result.attempted.get(x.name)],
    }


# ------------------------------------------------------------------ writers
def _clean_json(obj: Any) -> Any:
    from bench.report import _clean  # noqa: PLC0415 - one NaN policy for every report

    return _clean(obj)


def auc_svg(rows: list[dict[str, Any]], clean_auc: float | None) -> str:
    """Horizontal bars: AUC per perturbation; the dashed line is the clean AUC."""
    shown = [r for r in rows if r.get("auc") is not None]
    if not shown:
        return ""
    width, label_w, bar_h, gap, pad = 640, 170, 16, 6, 24
    plot_w = width - label_w - 60
    height = pad * 2 + len(shown) * (bar_h + gap)

    def x(v: float) -> float:
        return label_w + max(0.0, min(1.0, v)) * plot_w

    parts = [
        f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="ROC-AUC per perturbation">',
        f'<line x1="{x(0.5):.1f}" y1="{pad - 8}" x2="{x(0.5):.1f}" y2="{height - pad + 4}" class="frame"/>',
        f'<text x="{x(0.5):.1f}" y="{pad - 12}" class="axis">0.5 chance</text>',
    ]
    for i, r in enumerate(shown):
        y = pad + i * (bar_h + gap)
        cls = "bar bad" if (r.get("delta_auc") or 0.0) <= -0.05 else "bar"
        parts.append(
            f'<text x="{label_w - 8}" y="{y + bar_h - 4}" class="tag" text-anchor="end">{html.escape(r["perturbation"])}</text>'
        )
        parts.append(
            f'<rect x="{label_w}" y="{y}" width="{x(r["auc"]) - label_w:.1f}" height="{bar_h}" class="{cls}"/>'
        )
        parts.append(f'<text x="{x(r["auc"]) + 6:.1f}" y="{y + bar_h - 4}" class="tag">{r["auc"]:.3f}</text>')
    if clean_auc is not None:
        parts.append(
            f'<line x1="{x(clean_auc):.1f}" y1="{pad - 8}" x2="{x(clean_auc):.1f}" y2="{height - pad + 4}" class="diag"/>'
            f'<text x="{x(clean_auc):.1f}" y="{height - 6}" class="axis">clean {clean_auc:.3f}</text>'
        )
    parts.append("</svg>")
    return "".join(parts)


def write(report: dict[str, Any], result: RobustnessRun, out_dir: str, name: str) -> dict[str, pathlib.Path]:
    out = pathlib.Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    paths = {
        "csv": out / f"{name}.robustness.csv",
        "json": out / f"{name}.robustness.json",
        "html": out / f"{name}.robustness.html",
    }
    with open(paths["csv"], "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["file", "label", "perturbation", "clean", "perturbed", "delta"])
        for q in result.pairs:
            w.writerow(
                [
                    pathlib.Path(q.sample.path).name,
                    q.sample.label,
                    q.perturbation,
                    round(q.clean, 6),
                    round(q.perturbed, 6),
                    round(q.perturbed - q.clean, 6),
                ]
            )
    clean = _clean_json(report)
    paths["json"].write_text(json.dumps(clean, indent=2), encoding="utf-8")
    paths["html"].write_text(render_html(clean), encoding="utf-8")
    return paths


def render_html(report: dict[str, Any]) -> str:
    from bench.report import template_env  # noqa: PLC0415

    return (
        template_env()
        .get_template("robustness.html.j2")
        .render(r=report, auc_svg=auc_svg(report["rows"], report["clean"].get("auc")))
    )
