# Area C: Evaluation, calibration and trustworthiness

The project's credibility rests on **measured** accuracy, not on model-card claims. Deepfake-Eval-2024 shows that open-source detectors lose about half their AUC on real 2024 deepfakes [1]. A mentor will ask "how well does it actually work?", and this area answers that with numbers. It is also the gate for every new model or evidence source in area A.

---

## C1. Benchmark harness v2 (multi-dataset, multi-metric, HTML report)

| | |
|---|---|
| Priority | **Must** |
| Effort | L (3–4 person-weeks) |
| Estimated lines | harness 3,000 · report template 800 · tests 1,000 → **~4.8k** |
| New dependencies | `scikit-learn` (metrics, dev only), `jinja2` (report) |
| Constraints | Runs offline on the laptop (CPU). Datasets are **not committed** (size, licences); the harness reads them from `../data/` |

**What it does.** It extends `scripts/benchmark.py` into a package, `backend/bench/`:

- **Dataset adapters** (`bench/datasets/`), each yielding `(path, label, group)`. Each dataset's terms of use go in its adapter docstring.

  | Modality | Datasets |
  |---|---|
  | Images | CIFAKE , GenImage subsets, Deepfake-Eval-2024 images [1] |
  | Faces / video | FaceForensics++ c23, Celeb-DF v2, Deepfake-Eval-2024 video [1] |
  | Audio | ASVspoof 2019 LA, In-the-Wild, Deepfake-Eval-2024 audio [1] |

- **Runners** call the *same* `Detector` and `EvidenceExtractor` classes as production, so the code being benchmarked is the code that ships.
- **Metrics:** AUC, EER, TPR at 1 % and 5 % FPR, accuracy at the production bands, the **"uncertain" rate**, latency p50/p95 and peak RSS (the memory-budget input for CLAUDE.md rule 3).
- **Slices:** per generator, compression level and resolution, and faces/no faces. Aggregate numbers hide where a model fails.
- **Report:** a static HTML page (`bench/report.html.j2`) with ROC curves, reliability diagrams (C2), a confusion matrix at the bands, and per-slice tables. Commit the CSV and HTML outputs of each run to `docs/benchmarks/<date>/` as evidence.

**Decisions it unlocks:**
- `max` vs `weighted` aggregation (open item in CLAUDE.md);
- bands;
- whether each area A signal may affect the verdict;
- keeping or replacing a model.

**Tests.** A tiny synthetic dataset (generated images and sine audio) in `tests/bench/` checks that the metric code is correct against hand-computed AUC and EER. CI runs this; full benchmarks run manually.

---

## C2. Calibration, uncertainty and abstention

| | |
|---|---|
| Priority | **Should** (needs a team decision, see below) |
| Effort | M (2 person-weeks) |
| Estimated lines | backend 700 · frontend 300 · tests 600 → **~1.6k** |

**What it does**
- **Reliability diagrams and Expected Calibration Error** for every model from C1, showing whether "0.8" really means 80 %.
- **Calibration maps** (temperature scaling or isotonic regression) fitted on a held-out split, stored as a few numbers per model (`backend/app/calibration/<model>.json`), applied after inference.
- **Conformal prediction:** turns calibrated scores into a set-valued answer ({real}, {fake} or {real, fake}) with a guaranteed error rate on exchangeable data. `{real, fake}` maps naturally to the existing `uncertain` verdict.

**Team decision needed.** CLAUDE.md says "pretrained models only, the team does not train any model". Fitting 1–2 calibration parameters on a held-out set is not training a model, but log it in the design doc as a requirements clarification before shipping. Until then, ship the **measurement** (reliability diagrams) and not the **correction**.

---

## C3. Robustness and adversarial test suite

| | |
|---|---|
| Priority | **Should** |
| Effort | M (2 person-weeks) |
| Estimated lines | suite 1,200 · tests 600 → **~1.8k** |

**What it does.** It applies controlled perturbations to benchmark samples and reports how scores move:
- JPEG quality 95/75/50, resize ×0.5/×0.25, crop, Gaussian noise, blur;
- screenshot simulation (resize plus re-encode);
- platform recompression profiles (WhatsApp-like, Telegram-like: ffmpeg presets);
- audio: MP3/Opus re-encode, resampling, background noise, a phone-band filter.

Outputs a **robustness table** (AUC per perturbation) and a "score stability" metric (mean |Δp|).

Simple white-box attacks (FGSM, PGD with a small ε) on the face model show how fragile a classifier is. Put them in the **report only, never in the product**.

**Status: built.**
- **Code.** `backend/bench/perturb.py` is the catalogue (23 perturbations: 13 image, 6 audio, 4 video; `python -m bench --list-perturbations`). `backend/bench/robustness.py` scores every sample clean and once per perturbation with the same production scorer as C1. `backend/bench/adversarial.py` holds FGSM and targeted L∞ PGD on the face model.
- **Usage.** `python -m bench --target image --data ../data/genimage --perturb default` (or `all`, or a comma list). `python -m bench --target face --data ../data/faces --adversarial --eps 1,2,4`. Outputs are `<name>.robustness.{json,csv,html}`, plus the plain C1 report from the clean scores, so nothing is scored twice. `--baseline` still gates on the clean AUC.
- **Metrics per perturbation:**
  - AUC next to the clean AUC *on the same samples* (ΔAUC);
  - mean and p95 |Δp|, and the signed Δp for fakes and reals separately;
  - at the bands: verdict flip rate, **evasion rate** (fakes caught clean, missed after) and **new false-alarm rate**;
  - **lost** samples (scored clean but not after, e.g. "no face" after a downscale), with their reasons.
- **Attacks.** They run on the 224×224 crop the model sees, in [0, 1] pixel space, in two directions:
  - `evade`: fake crops pushed below the fake band;
  - `frame`: real crops pushed into it.

  `torch.autograd.grad` is used, so the weights never accumulate gradients. A test asserts that nothing under `app/` imports `bench`.
- **Constraints.** Offline and CPU-only. Audio and video go through the workers' `ffmpeg` (list args, timeout). Noise is seeded per file *name*, so runs are comparable. Degraded copies live in a private temp directory and each is deleted once scored. CSVs keep file names only.
- **Deviations, and why:**
  - Platform profiles are named `-like` because WhatsApp's and Telegram's pipelines are undocumented; they approximate published size caps and quality levels.
  - Audio codecs round-trip back to 16 kHz WAV, so the comparison measures the codec's loss, not which decoder the scorer happens to have.
- **Tests.** `tests/bench/test_robustness.py` covers every perturbation's output, hand-computed evasion/flip rates, lost accounting, temp cleanup, the CLI and the report. `tests/bench/test_adversarial.py` checks that FGSM equals the analytic optimum on a linear model, PGD stays in its ε-ball, and the real EfficientNet-B0 path (random weights) matches the served scores and leaves the weights untouched.

---

## C4. Generated model cards and data sheets

| | |
|---|---|
| Priority | **Could** |
| Effort | S (1 person-week) |
| Estimated lines | generator 500 · frontend 400 · tests 200 → **~1.1k** |

**What it does.** `scripts/model_cards.py` combines:
- `frontend/src/config/models.ts` (id, architecture, licence, weaknesses);
- pinned revisions;
- the latest C1 numbers.

It emits a Markdown model card per model, and an About-page section listing licences (the CC BY-NC notice is already required) with *measured* weaknesses. `check_parity` gains a check that every served model has a card.

**Status: built.**
- **Code.** `backend/scripts/model_cards.py` writes:
  - `docs/model-cards/<model>.md` and an index;
  - `frontend/src/config/measured.generated.ts`, which the About page (`Limitations.tsx`) shows under each model as "Measured · dataset · date". An unbenchmarked model says "Not benchmarked by the team yet" instead of showing nothing.
- **Inputs.** Only committed files:
  - `models.ts`;
  - the newest C1 `*.summary.json` and C3 `*.robustness.json` per model in `docs/benchmarks/`, matched on target *and* model id, so a video run doesn't count as the face model's;
  - the dataset adapters' "Terms" docstrings, for the data sheet.

  No timestamps are written, so `python -m scripts.model_cards --check` is exact.
- **Measured weaknesses.** These are template sentences with fixed thresholds, never free text:
  - false alarms or misses ≥ 10 %;
  - uncertain ≥ 30 %;
  - a slice ≥ 0.10 AUC below overall (n ≥ 10);
  - a perturbation costing ≥ 0.05 AUC, ≥ 20 % evasion or ≥ 20 % lost;
  - PGD evading ≥ 50 % at the smallest ε.
- **CI.** `check_parity` fails when a served model id has no card, or when a card or the generated TS is stale.
- **Deviation, and why.** The card shows the *benchmarked* revision (from the C1 run), not the `.env` pin. Pins differ per machine, so a card built from them could never be checked in CI. The live pin is on `GET /api/v1/models`.
- **Tests.** `tests/test_model_cards.py` runs the real bench CLI and builds cards from its output (deterministic, no local paths). It also covers the thresholds and both `check_parity` failures. `limitations.test.tsx` covers the pending and measured states.

---

## C5. Production score monitoring (privacy-preserving)

| | |
|---|---|
| Priority | **Could** |
| Effort | M (1.5 person-weeks) |
| Estimated lines | backend 900 · frontend 800 · tests 500 → **~2.2k** |

**What it does**
- Prometheus histograms of `fake_probability` per model and media type. These are already partly possible with `app/core/metrics.py`.
- **The uncertain-rate over time.**
- A drift alarm: the population stability index between this week's score histogram and the benchmark's.

**Privacy.** Aggregates only, no per-request records beyond what exists. Metrics are on Prometheus, on 127.0.0.1 only.

**Why.** When a new generator becomes popular, the score distribution shifts before anyone reports a miss.

**Status: built**, with Prometheus as the operator's view.
- **Store.** `app/services/monitoring.py` keeps one Redis hash per UTC day, media type and series (`overall` or a task string), written by workers after each computed analysis. Each hash holds 20 bins of score counts, plus verdict counts for `overall`.
  - No ids, no times finer than a day.
  - Keys expire after `MML_MONITORING_RETENTION_DAYS` (35).
  - A test checks that only `bNN` / `v:<verdict>` fields ever exist.
- **Gauges.** At each `/metrics` scrape the API recomputes three gauges:
  - `mml_score_psi{media_type, series, reference}`;
  - `mml_uncertain_rate{media_type}`;
  - `mml_scored_window`.

  The reference is `benchmark`, from `python -m scripts.score_monitor reference --scores <C1 scores.csv> ...` and `MML_MONITORING_REFERENCE_PATH`. Without one it is `trailing`, the 4 weeks before the window. Windows under `MML_MONITORING_MIN_SAMPLES` report NaN.
- **Alerts.** `observability/alerts.yml`:
  - `ScoreDrift` fires when PSI > 0.25 for 1 h;
  - `UncertainRateHigh` fires when over half the week's verdicts are uncertain for 6 h.

  `python -m scripts.score_monitor report` prints the same table without Prometheus.
- **Deviations, and why:**
  - No dashboard page. Prometheus listens on 127.0.0.1 only, which is the admin-only view on the laptop.
  - Counts come from Redis, not worker Prometheus counters: Prometheus scrapes only the API, so worker-side counters such as `mml_verdicts_total` never reach it. Cached results aren't re-counted.
- **Tests.** `tests/test_monitoring.py` covers PSI by hand, the trailing and benchmark references, NaN under the minimum, gauge clearing and the CLI.

## Sources

1. Deepfake-Eval-2024: https://arxiv.org/html/2503.02857v4 · https://github.com/nuriachandra/Deepfake-Eval-2024
2. DeepfakeBench (standardised protocols, 15 detectors, 9 datasets): https://arxiv.org/pdf/2307.01426
