"""C4: generated model cards and data sheets (docs/features/03-evaluation.md).

    python -m scripts.model_cards            # write docs/model-cards/*.md + frontend measured.generated.ts
    python -m scripts.model_cards --check    # exit 1 when either is stale (run by check_parity in CI)

Inputs, all committed, so the output is a pure function of the repository:
* ``frontend/src/config/models.ts``: id, architecture, licence, input, training data and the
  *stated* weakness of each served model (the same text the About page shows);
* the latest C1 run per model in ``docs/benchmarks/<date>/<target>.summary.json`` and the latest
  C3 run in ``<target>.robustness.json``: the *measured* numbers and weaknesses;
* the dataset adapters' docstrings (``bench/datasets.py``): each benchmark dataset's terms of use.

Deliberately **not** an input: the deployment pins in ``.env``. They differ per machine, so a card
built from them could never be checked in CI. A card states the revision that was *benchmarked*
(recorded by C1 in the summary); the live pin is on ``GET /api/v1/models``.

No timestamps are written (the benchmark's own date is used), so ``--check`` is exact.
Measured weaknesses are template sentences with fixed thresholds, never free text.
"""

from __future__ import annotations

import argparse
import json
import os
import pathlib
import re
import sys
from dataclasses import dataclass
from typing import Any

BACKEND = pathlib.Path(__file__).resolve().parents[1]
REPO = BACKEND.parents[1]
DEFAULTS = {
    "frontend": BACKEND.parent / "frontend",
    "benchmarks": REPO / "docs" / "benchmarks",
    "cards": REPO / "docs" / "model-cards",
}
TS_PATH = pathlib.Path("src/config/measured.generated.ts")  # relative to the frontend
KEYS = ("image", "face", "audio")  # registry keys with their own model (video reuses face + audio)
FIELDS = ("id", "task", "checkName", "architecture", "family", "input", "trainedOn", "licence", "url", "weakness")

# Thresholds for a *measured* weakness sentence. Fixed here, documented in the card.
FALSE_ALARM, MISS, UNCERTAIN = 0.10, 0.10, 0.30
SLICE_GAP, MIN_SLICE = 0.10, 10
AUC_DROP, EVASION, LOST = 0.05, 0.20, 0.20
ATTACK_SUCCESS = 0.50
MAX_WEAKNESSES = 6


@dataclass(frozen=True)
class Spec:
    key: str
    id: str
    task: str
    checkName: str  # noqa: N815 - mirrors the models.ts field name
    architecture: str
    family: str
    input: str
    trainedOn: str  # noqa: N815
    licence: str
    url: str
    weakness: str

    @property
    def slug(self) -> str:
        return re.sub(r"[^a-z0-9.-]+", "-", self.id.lower().replace("/", "--")).strip("-")


# ------------------------------------------------------------------ inputs
def parse_models_ts(text: str) -> dict[str, Spec]:
    """The ``MODELS`` record of models.ts. Every field must be a one-line string literal."""
    block = re.search(r"export const MODELS[^=]*=\s*\{(.*?)\n\};", text, re.S)
    if not block:
        raise ValueError("models.ts has no MODELS record")
    specs: dict[str, Spec] = {}
    for key, body in re.findall(r"\n  (\w+): \{\s*\n(.*?)\n  \},", block.group(1), re.S):
        values = {k: json.loads(v) for k, v in re.findall(r'^\s*(\w+): ("(?:[^"\\]|\\.)*"),?$', body, re.M)}
        missing = [f for f in ("key", *FIELDS) if f not in values]
        if missing:
            raise ValueError(f"models.ts MODELS.{key} is missing {missing}")
        specs[key] = Spec(**{f: values[f] for f in ("key", *FIELDS)})
    return specs


def _load_runs(benchmarks: pathlib.Path, suffix: str) -> list[tuple[pathlib.Path, dict[str, Any]]]:
    runs = []
    for path in sorted(benchmarks.glob(f"*/*{suffix}")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue  # a half-written run is not evidence
        if isinstance(data, dict) and isinstance(data.get("meta"), dict):
            runs.append((path, data))
    return runs


def latest(runs: list[tuple[pathlib.Path, dict[str, Any]]], spec: Spec) -> tuple[pathlib.Path, dict[str, Any]] | None:
    """Newest run of this model *as its own target* (a video run also names the face model)."""
    mine = [(p, d) for p, d in runs if d.get("target") == spec.key and d["meta"].get("model") == spec.id]
    if not mine:
        return None
    return max(mine, key=lambda pd: (str(pd[1]["meta"].get("generated") or ""), str(pd[0])))


def dataset_terms(adapter: str | None) -> str | None:
    """The 'Terms' paragraph of a C1 adapter's docstring (each adapter states its dataset's terms)."""
    from bench.datasets import ADAPTERS  # noqa: PLC0415 - stdlib-only module

    fn = ADAPTERS.get(adapter or "")
    doc = (fn.__doc__ if fn else None) or ""
    text = " ".join(line.strip() for line in doc.strip().splitlines())
    m = re.search(r"Terms?:\s*(.*?)(?:\s+Slice:|$)", text)
    return m.group(1).strip() if m else None


# ------------------------------------------------------------------ measured weaknesses
def _pct(v: float) -> str:
    return f"{v * 100:.0f} %"


def measured_weaknesses(c1: dict[str, Any] | None, c3: dict[str, Any] | None) -> list[str]:
    """Plain-language sentences for weaknesses the benchmark actually measured (fixed thresholds)."""
    out: list[str] = []
    if c1:
        o, ds = c1.get("overall") or {}, (c1.get("meta") or {}).get("dataset") or "the benchmark"
        if (v := o.get("false_alarm_rate")) is not None and v >= FALSE_ALARM:
            out.append(f"Called {_pct(v)} of real files “likely fake” on {ds}.")
        if (v := o.get("miss_rate")) is not None and v >= MISS:
            out.append(f"Called {_pct(v)} of fake files “likely real” on {ds}.")
        if (v := o.get("uncertain_rate")) is not None and v >= UNCERTAIN:
            out.append(f"Left {_pct(v)} of files “uncertain” on {ds}.")
        overall = o.get("auc")
        weak = []
        for key, rows in sorted((c1.get("slices") or {}).items()):
            for row in rows:
                a = row.get("auc")
                if overall is not None and a is not None and row.get("n", 0) >= MIN_SLICE and a <= overall - SLICE_GAP:
                    weak.append((a, key, row))
        for a, key, row in sorted(weak, key=lambda t: (t[0], t[1], str(t[2]["value"])))[:3]:
            out.append(f"Weaker on {key} = {row['value']}: AUC {a:.2f} against {overall:.2f} overall (n = {row['n']}).")
    if c3:
        rows = c3.get("rows") or []
        for row in sorted((r for r in rows if (r.get("delta_auc") or 0) <= -AUC_DROP), key=lambda r: r["delta_auc"]):
            out.append(f"{row['description']}: AUC falls from {row['auc_clean']:.2f} to {row['auc']:.2f}.")
        for row in rows:
            ev = row.get("evasion_rate")
            if ev is not None and ev >= EVASION and row.get("n_fake_caught_clean", 0) >= MIN_SLICE:
                out.append(f"{row['description']}: {_pct(ev)} of caught fakes are no longer flagged.")
            attempted = row.get("attempted") or 0
            if attempted and row.get("lost", 0) / attempted >= LOST:
                reasons = row.get("lost_reasons") or {}
                why = max(sorted(reasons), key=lambda k: reasons[k]) if reasons else "unknown"
                out.append(
                    f"{row['description']}: {_pct(row['lost'] / attempted)} of files could no longer be scored ({why})."
                )
        attacks = [
            r
            for r in ((c3.get("adversarial") or {}).get("rows") or [])
            if r.get("method") == "pgd"
            and r.get("direction") == "evade"
            and (r.get("success_rate") or 0) >= ATTACK_SUCCESS
        ]
        if attacks:
            r = min(attacks, key=lambda x: x["eps_255"])
            out.append(
                f"White-box attack (PGD, ε = {r['eps_255']:g}/255, report only): "
                f"{_pct(r['success_rate'])} of caught fake faces evade."
            )
    return out[:MAX_WEAKNESSES]


# ------------------------------------------------------------------ outputs
def _num(v: Any, d: int = 3) -> str:
    return "–" if v is None else f"{v:.{d}f}"


def _rate(v: Any) -> str:
    return "–" if v is None else f"{v * 100:.1f} %"


def _date(run: dict[str, Any]) -> str:
    return str((run.get("meta") or {}).get("generated") or "")[:10] or "undated"


def _link(json_path: pathlib.Path, json_suffix: str, html_suffix: str, cards: pathlib.Path) -> str:
    """Markdown link from a card to the HTML report written next to a run's JSON."""
    html = json_path.with_name(json_path.name.removesuffix(json_suffix) + html_suffix)
    return f"[{html.name}]({pathlib.Path(os.path.relpath(html, cards)).as_posix()})"


def render_card(
    spec: Spec,
    c1: tuple[pathlib.Path, dict[str, Any]] | None,
    c3: tuple[pathlib.Path, dict[str, Any]] | None,
    cards: pathlib.Path,
) -> str:
    c1d, c3d = (c1[1] if c1 else None), (c3[1] if c3 else None)
    revision = ((c1d or c3d or {}).get("meta") or {}).get("revision")
    lines = [
        f"# Model card: {spec.id}",
        "",
        "<!-- GENERATED by backend/scripts/model_cards.py (C4). Do not edit: change models.ts or",
        "     re-run the benchmark, then `python -m scripts.model_cards`. check_parity fails when stale. -->",
        "",
        f"**{spec.checkName}** in Mad-Eye Moody Lens. DA-IICT IT314 coursework; pretrained, not trained by the team.",
        "",
        "## Model details",
        "",
        "| | |",
        "|---|---|",
        f"| Model | [{spec.id}]({spec.url}) |",
        f"| Architecture | {spec.architecture}"
        + ("" if spec.family in spec.architecture else f" ({spec.family})")
        + " |",
        f"| Task string | `{spec.task}` |",
        f"| Input | {spec.input} |",
        f"| Licence | {spec.licence} |",
        f"| Benchmarked revision | `{revision}` |" if revision else "| Benchmarked revision | not benchmarked yet |",
        '| Live revision | `GET /api/v1/models` (pinned in `.env`, CLAUDE.md "Changing a model") |',
        "",
        "## Intended use",
        "",
        "- One of several signals behind a *probabilistic* verdict (`likely_real` / `uncertain` / `likely_fake`);",
        "  combined with the other checks by `MML_AGGREGATION` (the maximum by default).",
        "- **Out of scope:** commercial use (licences), legal or forensic decisions, and acting on this score alone.",
        "",
        "## Training data (as stated by the publisher, not verified by the team)",
        "",
        spec.trainedOn,
        "",
        "## Evaluation (C1)",
        "",
    ]
    if c1d and c1:
        o = c1d.get("overall") or {}
        meta = c1d.get("meta") or {}
        lines += [
            f"Latest run: **{meta.get('dataset', '?')}**, {_date(c1d)}, adapter `{meta.get('adapter', '?')}`, "
            f"{o.get('n', 0)} files ({o.get('n_real', 0)} real, {o.get('n_fake', 0)} fake). "
            f"Report: {_link(c1[0], '.summary.json', '.html', cards)}.",
            "",
            "| ROC-AUC | EER | TPR @ 1 % FPR | TPR @ 5 % FPR | uncertain | false alarms | misses | latency p50 | peak RSS |",
            "|---|---|---|---|---|---|---|---|---|",
            f"| {_num(o.get('auc'))} | {_rate(o.get('eer'))} | {_rate(o.get('tpr_at_1fpr'))} | {_rate(o.get('tpr_at_5fpr'))} "
            f"| {_rate(o.get('uncertain_rate'))} | {_rate(o.get('false_alarm_rate'))} | {_rate(o.get('miss_rate'))} "
            f"| {_num((c1d.get('latency_s') or {}).get('p50'), 2)} s | {_num(c1d.get('peak_rss_mb'), 0)} MB |",
            "",
            f"Bands: ≤ {meta.get('band_low')} likely_real, ≥ {meta.get('band_high')} likely_fake.",
        ]
        if (ece := (c1d.get("reliability") or {}).get("ece")) is not None:
            lines += ["", f"Calibration (C2, measured only): expected calibration error {ece:.3f}."]
        terms = dataset_terms(meta.get("adapter"))
        lines += [
            "",
            "### Data sheet",
            "",
            f"- Dataset: {meta.get('dataset', '?')} via adapter `{meta.get('adapter')}`.",
        ]
        lines += [f"- Terms: {terms}" if terms else "- Terms: see the dataset's own licence."]
        if meta.get("limit_per_class"):
            lines += [f"- Sampled: first {meta['limit_per_class']} files per class (sorted, deterministic)."]
    else:
        lines += ["Not benchmarked yet. Run `python -m bench --target " + spec.key + " ...` and commit the output to",
                  "`docs/benchmarks/<date>/`; until then the only numbers are the publisher's."]  # fmt: skip
    lines += ["", "## Robustness (C3)", ""]
    if c3d and c3 and c3d.get("rows"):
        lines += [
            f"Latest run: {(c3d.get('meta') or {}).get('dataset', '?')}, {_date(c3d)}. "
            f"Report: {_link(c3[0], '.robustness.json', '.robustness.html', cards)}.",
            "",
            "| Perturbation | n | AUC clean → after | mean abs Δ score | evasion | new false alarms |",
            "|---|---|---|---|---|---|",
        ]
        for r in c3d["rows"]:
            lines.append(
                f"| {r['description']} | {r.get('n', 0)} | {_num(r.get('auc_clean'))} → {_num(r.get('auc'))} "
                f"| {_num(r.get('mean_abs_delta'))} | {_rate(r.get('evasion_rate'))} | {_rate(r.get('new_false_alarm_rate'))} |"
            )
    else:
        lines += ["Not measured yet (`python -m bench --target " + spec.key + " --perturb default ...`)."]
    weak = measured_weaknesses(c1d, c3d)
    lines += ["", "## Weaknesses", "", f"**Stated** (models.ts): {spec.weakness}", ""]
    if weak:
        lines += ["**Measured** (thresholds in `scripts/model_cards.py`):", "", *(f"- {w}" for w in weak)]
    else:
        lines += ["**Measured:** none above the thresholds yet" + ("." if (c1d or c3d) else " (no benchmark run).")]
    lines += [
        "",
        "## Ethical considerations",
        "",
        "- A false “likely fake” can harm a real person, so the UI says “probabilistic estimate” and shows the evidence.",
        "- No uploaded media, frames, crops, file names or EXIF are stored; benchmark CSVs keep file names only.",
        "- Detector accuracy drops sharply on in-the-wild media (Deepfake-Eval-2024: about half the AUC).",
        "",
    ]
    return "\n".join(lines)


def measured_record(spec: Spec, c1: dict[str, Any] | None, c3: dict[str, Any] | None) -> dict[str, Any]:
    bench: dict[str, Any] | None = None
    if c1:
        o, meta = c1.get("overall") or {}, c1.get("meta") or {}
        bench = {
            "dataset": meta.get("dataset"),
            "date": _date(c1),
            "n": o.get("n", 0),
            "auc": o.get("auc"),
            "eer": o.get("eer"),
            "uncertainRate": o.get("uncertain_rate"),
            "falseAlarmRate": o.get("false_alarm_rate"),
            "missRate": o.get("miss_rate"),
        }
    return {
        "card": f"docs/model-cards/{spec.slug}.md",
        "benchmark": bench,
        "robustnessTested": bool(c3 and c3.get("rows")),
        "weaknesses": measured_weaknesses(c1, c3),
    }


def render_ts(records: dict[str, dict[str, Any]]) -> str:
    body = json.dumps(records, indent=2, ensure_ascii=False)
    return (
        "// GENERATED by backend/scripts/model_cards.py (C4) from models.ts and docs/benchmarks/.\n"
        "// Do not edit: run `python -m scripts.model_cards` (check_parity fails when this is stale).\n"
        'import type { RegistryKey } from "./models";\n\n'
        "export interface MeasuredBenchmark {\n"
        "  dataset: string | null;\n  date: string;\n  n: number;\n  auc: number | null;\n  eer: number | null;\n"
        "  uncertainRate: number | null;\n  falseAlarmRate: number | null;\n  missRate: number | null;\n}\n\n"
        "export interface MeasuredCard {\n"
        "  /** Repository path of the generated Markdown model card. */\n  card: string;\n"
        "  /** Latest C1 run of this model; null until it has been benchmarked. */\n"
        "  benchmark: MeasuredBenchmark | null;\n  robustnessTested: boolean;\n"
        "  /** Measured (not stated) weaknesses, template sentences. */\n  weaknesses: string[];\n}\n\n"
        f"export const MEASURED: Record<RegistryKey, MeasuredCard> = {body};\n"
    )


def build(frontend: pathlib.Path, benchmarks: pathlib.Path, cards: pathlib.Path) -> dict[pathlib.Path, str]:
    """Every output file and its exact content."""
    specs = parse_models_ts((frontend / "src/config/models.ts").read_text(encoding="utf-8"))
    missing = [k for k in KEYS if k not in specs]
    if missing:
        raise ValueError(f"models.ts MODELS lacks {missing}")
    c1_runs = _load_runs(benchmarks, ".summary.json")
    c3_runs = _load_runs(benchmarks, ".robustness.json")
    out: dict[pathlib.Path, str] = {}
    records: dict[str, dict[str, Any]] = {}
    for key in KEYS:
        spec = specs[key]
        c1, c3 = latest(c1_runs, spec), latest(c3_runs, spec)
        out[cards / f"{spec.slug}.md"] = render_card(spec, c1, c3, cards)
        records[key] = measured_record(spec, c1[1] if c1 else None, c3[1] if c3 else None)
    out[frontend / TS_PATH] = render_ts(records)
    return out


def stale(outputs: dict[pathlib.Path, str]) -> list[pathlib.Path]:
    return [p for p, text in outputs.items() if not p.exists() or p.read_text(encoding="utf-8") != text]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m scripts.model_cards", description=__doc__.splitlines()[0])
    for name, default in DEFAULTS.items():
        ap.add_argument(f"--{name}", type=pathlib.Path, default=default)
    ap.add_argument("--check", action="store_true", help="exit 1 if any generated file is stale; write nothing")
    a = ap.parse_args(argv)
    outputs = build(a.frontend.resolve(), a.benchmarks.resolve(), a.cards.resolve())
    if a.check:
        old = stale(outputs)
        for p in old:
            print(f"stale: {p}")
        if old:
            print("Model cards are out of date: run `python -m scripts.model_cards` in backend/.")
        return 1 if old else 0
    for path, text in outputs.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        print(f"wrote {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
