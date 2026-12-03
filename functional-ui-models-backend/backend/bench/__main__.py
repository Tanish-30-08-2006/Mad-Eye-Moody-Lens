"""CLI for the C1 harness. Offline and CPU-only; datasets are read from disk, never committed.

    python -m bench --target image --adapter cifake --data ../data/cifake --limit 500 --out ../docs/benchmarks/<date>
    python -m bench --target ela --adapter manifest --data ../data/splices/manifest.csv
    python -m bench --target face --adapter folder --data ../data/faces --baseline 0.91   # regression gate
    python -m bench --target pipeline-image --compare-aggregations --data ../data/faces   # A5: max vs weighted
    python -m bench --target image --data ../data/genimage --perturb default              # C3: robustness
    python -m bench --target face --data ../data/faces --limit 100 --adversarial         # C3: FGSM/PGD
    python -m bench --list-perturbations

Exit code 1 when ``--baseline`` is given and ROC-AUC falls more than 0.02 below it (clean AUC;
with ``--perturb`` the gate still applies to the clean scores, which are part of the run).
"""

from __future__ import annotations

import argparse
import datetime
import sys

from bench import aggregation, datasets, perturb, report, robustness, runners


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m bench", description=__doc__.splitlines()[0])
    ap.add_argument("--target", help="image|face|audio|video|pipeline-image or an extractor name")
    ap.add_argument("--adapter", default="folder", choices=sorted(datasets.ADAPTERS))
    ap.add_argument("--data", help="dataset root (or manifest CSV for --adapter manifest)")
    ap.add_argument("--dataset-name", default=None, help="shown in the report title")
    ap.add_argument("--limit", type=int, default=None, help="max samples per class (deterministic)")
    ap.add_argument("--out", default=f"benchmarks/{datetime.date.today().isoformat()}")
    ap.add_argument("--name", default=None, help="output file stem (default: <target>)")
    ap.add_argument("--baseline", type=float, default=None, help="recorded ROC-AUC to guard against")
    ap.add_argument(
        "--compare-aggregations",
        action="store_true",
        help="pipeline-image only: also score every MML_AGGREGATION strategy on the same per-check scores",
    )
    ap.add_argument(
        "--perturb",
        default=None,
        metavar="SPEC",
        help="C3: also score degraded copies: 'default', 'all' or a comma list (see --list-perturbations)",
    )
    ap.add_argument("--adversarial", action="store_true", help="C3: FGSM/PGD on the face model (face target only)")
    ap.add_argument("--eps", default="1,2,4", help="C3 attack budgets, grey levels out of 255 (default 1,2,4)")
    ap.add_argument("--pgd-steps", type=int, default=10)
    ap.add_argument("--list-perturbations", action="store_true", help="print the C3 catalogue and exit")
    a = ap.parse_args(argv)
    if a.list_perturbations:
        for p in perturb.CATALOGUE.values():
            print(
                f"{p.name:<22} {p.modality:<6} {p.family:<12} {'default' if p.default else '       '}  {p.description}"
            )
        return 0
    if not a.target or not a.data:
        ap.error("--target and --data are required")
    if a.compare_aggregations and a.target != "pipeline-image":
        ap.error("--compare-aggregations needs --target pipeline-image")
    if a.adversarial and a.target != "face":
        ap.error("--adversarial needs --target face (the only white-box CNN in the product)")
    if a.compare_aggregations and (a.perturb or a.adversarial):
        ap.error("--compare-aggregations can't be combined with --perturb/--adversarial")
    try:
        perturbations = perturb.select(a.perturb) if a.perturb else []
        eps = [float(v) for v in a.eps.split(",") if v.strip()]
    except ValueError as exc:
        ap.error(str(exc))
    if a.adversarial and (not eps or any(not 0 < e <= 64 for e in eps)):
        ap.error("--eps values must be in (0, 64] grey levels")

    from app.core.config import settings  # noqa: PLC0415

    samples = list(datasets.ADAPTERS[a.adapter](a.data, a.limit))
    if not samples:
        print("no samples found", file=sys.stderr)
        return 2
    print(f"{len(samples)} samples · target {a.target}", flush=True)
    if a.perturb or a.adversarial:
        return _robustness(a, samples, perturbations, eps, settings)
    per_check: dict = {}
    scorer = aggregation.recording_pipeline_scorer(per_check) if a.compare_aggregations else None
    scored, stats = runners.run(a.target, samples, scorer=scorer, progress=_progress(len(samples)))
    meta = _meta(a, settings)
    banded = runners.is_probability(a.target)
    rep = report.compute(a.target, scored, stats, settings.band_low, settings.band_high, banded, meta)
    if a.compare_aggregations:
        rep["aggregations"] = aggregation.compare(
            scored, per_check, settings.band_low, settings.band_high, settings.aggregation_weights
        )
    paths = report.write(rep, scored, a.out, a.name or a.target)
    o = rep["overall"]
    print(
        f"\nn={o.get('n')} auc={o.get('auc')} eer={o.get('eer')} skipped={stats.skipped} peak_rss={stats.peak_rss_mb:.0f}MB"
    )
    for row in rep.get("aggregations", []):
        print(
            f"{row['strategy']:>10}: auc={row.get('auc')} false_alarms={row.get('false_alarm_rate')} "
            f"false_alarms_with_faces={row['false_alarm_rate_with_faces']} uncertain={row.get('uncertain_rate')}"
        )
    for kind, path in paths.items():
        print(f"{kind:>4}: {path}")

    auc = o.get("auc")
    if a.baseline is not None and auc is not None and auc < a.baseline - 0.02:
        print(f"REGRESSION: ROC-AUC {auc:.3f} < baseline {a.baseline:.3f} - 0.02")
        return 1
    return 0


def _meta(a: argparse.Namespace, settings) -> dict:  # type: ignore[no-untyped-def,type-arg]
    model, revision = _model_info(a.target)
    return {
        "adapter": a.adapter,
        "dataset": a.dataset_name or a.data.rstrip("/").rsplit("/", 1)[-1],
        "model": model,
        "revision": revision,
        "band_low": settings.band_low,
        "band_high": settings.band_high,
        "aggregation": settings.aggregation,
        "limit_per_class": a.limit,
    }


def _robustness(a: argparse.Namespace, samples: list, perturbations: list, eps: list[float], settings) -> int:  # type: ignore[no-untyped-def,type-arg]
    """C3: clean + degraded scores (and optionally attacks); also writes the plain C1 report."""
    name = a.name or a.target
    banded = runners.is_probability(a.target)
    result = robustness.run(a.target, samples, perturbations, progress=_progress(len(samples)))
    meta = _meta(a, settings)
    rep = robustness.compute(a.target, result, perturbations, settings.band_low, settings.band_high, banded, meta)
    if a.adversarial:
        from bench import adversarial  # noqa: PLC0415 - needs torch; only for this flag

        print(f"attacking face crops: eps {eps} /255, PGD {a.pgd_steps} steps", flush=True)
        rep["adversarial"] = adversarial.run(samples, eps, settings.band_high, a.pgd_steps)
    paths = robustness.write(rep, result, a.out, name)
    # The clean scores are a complete C1 run: write that report too, so nothing is scored twice.
    c1 = report.compute(a.target, result.clean, result.stats, settings.band_low, settings.band_high, banded, meta)
    paths.update({f"c1-{k}": v for k, v in report.write(c1, result.clean, a.out, name).items()})

    print(f"\nclean: n={rep['clean'].get('n')} auc={rep['clean'].get('auc')} skipped={rep['skipped']}")
    for row in rep["rows"]:
        print(
            f"{row['perturbation']:>20}: n={row['n']} lost={row['lost']} auc={row.get('auc')} "
            f"dauc={row.get('delta_auc')} mean|dp|={row.get('mean_abs_delta')} evasion={row.get('evasion_rate')}"
        )
    for row in (rep.get("adversarial") or {}).get("rows", []):
        print(
            f"{row['method']:>6} eps={row['eps_255']:g}/255 {row['direction']}: "
            f"success={row['success_rate']} ({row['success']}/{row['n_eligible']})"
        )
    for kind, path in paths.items():
        print(f"{kind:>8}: {path}")
    clean_auc = rep["clean"].get("auc")
    if a.baseline is not None and clean_auc is not None and clean_auc < a.baseline - 0.02:
        print(f"REGRESSION: ROC-AUC {clean_auc:.3f} < baseline {a.baseline:.3f} - 0.02")
        return 1
    return 0


def _progress(total: int):  # type: ignore[no-untyped-def]
    step = max(1, total // 20)

    def tick(done: int) -> None:
        if done % step == 0 or done == total:
            print(f"  {done}/{total}", flush=True)

    return tick


def _model_info(target: str) -> tuple[str | None, str | None]:
    if target not in runners.DETECTOR_TARGETS:
        return target, None
    from app.detectors.registry import get_registry  # noqa: PLC0415

    det = get_registry()[target]
    return det.name, getattr(det, "revision", None)


if __name__ == "__main__":
    sys.exit(main())
