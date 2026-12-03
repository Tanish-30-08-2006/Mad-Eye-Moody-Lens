# Unit and Sub-system Testing

**System:** Mad-Eye Moody Lens (backend, web app, Chrome extension, Telegram bot)
**Build tested:** `main` at `1348254` (after pull request #170)
**Run date:** 3 December 2026
**Environments:** a CPU-only developer laptop (8 GB RAM class; Python 3.12, Node.js 26); GitHub Actions Ubuntu and Windows runners for CI.

This report covers **unit and sub-system testing**: each sub-system of the backend, and each client, tested on its own. The joins between sub-systems, processes and clients are covered in the companion report, [Integration Testing](../integration-testing/README.md). Black-box API (JUnit), white-box, mutation, GUI, regression, EQA and non-functional testing are reported in the other folders of `docs/`.

---

## Contents

1. [Results at a glance](#1-results-at-a-glance)
2. [Approach](#2-approach)
3. [Backend sub-systems](#3-backend-sub-systems)
4. [Web app](#4-web-app)
5. [Chrome extension](#5-chrome-extension)
6. [Telegram bot](#6-telegram-bot)
7. [How to reproduce](#7-how-to-reproduce)
8. [Files in this folder](#8-files-in-this-folder)

---

## 1. Results at a glance

| Suite | Sub-systems / files | Unit tests | Passed | Failed | Skipped |
|---|---|---:|---:|---:|---:|
| Backend (`functional-ui-models-backend/backend/tests`) | 10 sub-systems, 42 files | 500 | 500 | 0 | 0 |
| Web app (`functional-ui-models-backend/frontend/tests`) | 15 files | 138 | 138 | 0 | 0 |
| Chrome extension (`Browser_Extension/backend/tests`) | 23 files | 191 | 186 | 0 | 5 * |
| Telegram bot (`telegram-bot/tests/test_units.py`) | 1 file | 39 | 39 | 0 | 0 |
| **Total** | | **868** | **863** | **0** | **5** |

\* The 5 skipped extension tests are its live-server tests, which only run against a running API. They are reported in the [integration report](../integration-testing/README.md#43-clients-and-the-live-stack).

**Backend line coverage: 91.7 %** of 7,191 statements (all 701 backend tests, unit and in-process integration together). No defects were found at this level.

---

## 2. Approach

```mermaid
flowchart LR
    U["Unit<br/>one function or class,<br/>stub models, no network"] --> SS["Sub-system<br/>one backend package or client<br/>module through its public interface"]
    SS -. joins between sub-systems .-> I["Integration testing<br/>(separate report)"]
```

- **Unit vs integration** is decided per backend test from its fixtures. A test that uses the `client` (HTTP API) or `workers_up` fixture drives the API, the queue, the database and Redis together, so it belongs to integration testing (201 tests). Every other backend test exercises its unit directly (500 tests, this report).
- **Isolation:** backend unit tests use stub detectors (fixed scores, no model weights), temporary storage and no network; client tests mock the browser (`chrome.*`) or Telegram APIs.
- **Sub-systems:** the backend's `app/` package was divided into ten sub-systems by responsibility (section 3). The clients are each treated as one sub-system with several modules.

---

## 3. Backend sub-systems

`functional-ui-models-backend/backend/app`, tested with `pytest`. All optional libraries and model weights were installed, so no test was skipped.

| ID | Sub-system | Main modules | Test files | Unit tests | Result |
|---|---|---|---|---:|---|
| S1 | API, contract and errors | `api/routes.py`, `schemas.py`, `main.py` | `test_api`, `test_integration`, `test_hosting`, `test_bugfixes` | 36 | ✅ 36/36 |
| S2 | Upload validation, security and access | `core/uploads.py`, `core/ratelimit.py`, `core/fetch.py`, `core/auth.py`, `api/auth_routes.py` | `test_abuse`, `test_api_keys`, `test_auth`, `test_security_hardening`, `test_security_remediation`, `test_fetch` | 65 | ✅ 65/65 |
| S3 | Detectors (model wrappers) | `detectors/*` (label maps, face, image, audio, AASIST, ONNX, memory manager), ZeroTrue client | `test_units`, `test_real_face_model`, `test_aasist`, `test_onnx_runtime`, `test_memory`, `test_zerotrue_audio` | 66 | ✅ 66/66 |
| S4 | Evidence and forensics | `forensics/*` (C2PA, watermarks, metadata, ELA, JPEG, noise, spectrum, face tracks, lip-sync, pulse, known fakes) | `test_forensics`, `test_c2pa`, `test_watermark`, `test_known_fakes`, `test_temporal`, `test_lip_sync`, `test_rppg`, `test_evidence_api` | 118 | ✅ 118/118 |
| S5 | Explainability | `explain/*`, `services/explain_text.py` | `test_explain`, `test_audio_explain`, `test_summary` | 66 | ✅ 66/66 |
| S6 | Verdict, aggregation and result cache | `services/verdict.py`, `services/aggregate.py`, `services/cache.py` | `test_aggregate`, `test_cache` | 20 | ✅ 20/20 |
| S7 | Jobs, events, batches and webhooks | `services/jobs.py`, `services/dispatch.py`, `services/events.py`, `services/batches.py`, `services/webhooks.py`, `worker/*` | `test_events`, `test_webhooks`, `test_batch_url` | 7 | ✅ 7/7 |
| S8 | Receipts, monitoring and analytics | `services/receipts.py`, `services/monitoring.py`, `services/analytics.py`, `core/tracing.py` | `test_receipts`, `test_monitoring`, `test_analytics`, `test_tracing` | 31 | ✅ 31/31 |
| S9 | Duplicate image detector | `services/duplicate_detector.py` | `test_duplicate_detector` | 11 | ✅ 11/11 |
| S10 | Evaluation tooling | `bench/*`, `scripts/model_cards.py` | `bench/test_*`, `test_model_cards` | 80 | ✅ 80/80 |
| | **Total** | | **42 files** | **500** | **✅ 500/500** |

S7 and S1 are mostly exercised through the API, so most of their tests are integration tests (51 and 33, in the integration report).

**What the unit tests check, per sub-system (examples):**
- **S1:** error bodies are `{"error": ...}` with no internals; response headers; settings for hosted deployment (database URL, trusted client-IP header); regressions such as portrait 4K video, corrupt JPEG data and API keys compared in constant time.
- **S2:** upload order 413 → 415 → 422; decompression and frame-rate limits; HMAC-keyed rate limits; invalid API keys refused rather than downgraded; link fetching refuses private, loopback and metadata addresses; role checks and token revocation helpers.
- **S3:** label maps refuse unmappable or inverted models; verdict bands; face model loading with a SHA-256 check; AASIST against upstream's published configuration; ONNX export layout and parity; lazy model memory management.
- **S4:** each evidence extractor on crafted inputs (signed and tampered C2PA, the SDXL watermark, generator metadata, spliced JPEGs, noise and spectrum patterns), face tracking across frames, lip-sync against upstream's reference clip, pulse-signal quality gates, known-fake hash matching.
- **S5:** class-activation maps for each method and model, the faithfulness check, audio occlusion maps, and every "why this verdict" sentence template.
- **S6:** each aggregation strategy (property-based tests with Hypothesis), band edges, disagreement detection.
- **S8:** receipt signing and canonical JSON, score-drift statistics, daily analytics roll-ups, tracing attributes that never carry file names or IPs.
- **S9:** exact (SHA-256) and perceptual (pHash) matching thresholds.
- **S10:** benchmark metrics (AUC, EER, calibration), dataset adapters, perturbations and adversarial attacks, model-card generation; the harness also runs on Windows (CI job).

**Line coverage by package** (all 701 backend tests, `pytest --cov=app`):

| Package | Statements | Covered |
|---|---:|---:|
| `app/api` | 435 | 88.0 % |
| `app/core` | 1,182 | 88.7 % |
| `app/db` | 120 | 92.5 % |
| `app/detectors` | 1,141 | 93.2 % |
| `app/explain` | 269 | 99.6 % |
| `app/forensics` | 1,443 | 94.9 % |
| `app/preprocessing` | 116 | 94.0 % |
| `app/services` | 1,893 | 91.1 % |
| `app/worker` | 210 | 67.6 % † |
| `app/schemas.py`, `app/main.py` | 381 | 97.6 % |
| **All** | **7,191** | **91.7 %** |

† Tests run Celery tasks eagerly, so the worker's start-up signal handlers (model loading in `celery_app.py`) and the infrastructure-error retry paths in `tasks.py` are not executed. The start-up path is exercised by the cross-process integration runs, which coverage does not measure. CI enforces at least 85 % overall.

---

## 4. Web app

`node --test` over `functional-ui-models-backend/frontend/tests` (the logic modules; the React screens are covered by the GUI tests in [`docs/gui-testing/`](../gui-testing/)).

| Module under test | Test file(s) | Cases | Result |
|---|---|---:|---|
| Audio workbench (signal processing, fine scan) | `audioWorkbench.test.mjs` | 8 | ✅ |
| Result comparison | `comparison.test.mjs` | 7 | ✅ |
| Duplicate detector client | `duplicateDetector.test.mjs` | 9 | ✅ |
| EXIF viewer (GPS, metadata, validation) | `exif-gps`, `exif-metadata`, `exif-validation` | 31 | ✅ |
| External provider calls | `externalProvider.test.mjs` | 18 | ✅ |
| Multi-model registry (per-media profiles) | `multiModelRegistry.test.mjs` | 6 | ✅ |
| File signature analyzer | `fileSignatureAnalyzer.test.mjs` | 19 | ✅ |
| Forensic PDF report | `forensicReport.test.mjs` | 12 | ✅ |
| Hex viewer | `hexViewer.test.mjs` | 9 | ✅ |
| SHA-256 suite and manifest | `sha256.test.mjs`, `manifest.test.mjs` | 14 | ✅ |
| Navigation | `navigationSync.test.mjs` | 3 | ✅ |
| ZeroTrue audio client | `zerotrueAudio.test.mjs` | 2 | ✅ |
| **Total** | **15 files** | **138** | **✅ 138/138** |

---

## 5. Chrome extension

`node --test` over `Browser_Extension/backend/tests`, with a mocked `chrome.*` API: 23 files, 191 tests, **186 passed, 0 failed, 5 skipped** (the live-server tests).

| Area | Cases |
|---|---:|
| Service-worker message handling (`background.test.mjs`) | 24 |
| Provenance checks (bytes, declarations, metadata, panel, verifier) | 49 |
| Video report, side panel, evidence provider, banner de-duplication | 45 |
| Audio manager, audio security and verdicts, audio visuals | 17 |
| Provider readiness | 13 |
| Image batch | 9 |
| URL privacy and caching | 7 |
| ZeroTrue client and normaliser | 6 |
| Regressions from earlier reviews | 6 |
| Bounded downloads | 5 |
| Multi-model registry | 4 |
| Live-server tests (skipped here; see the integration report) | 5 |

---

## 6. Telegram bot

`pytest telegram-bot/tests/test_units.py`: **39/39 passed**. Covered: API errors passed through verbatim, an unreachable API, video time-outs cancelling the job, result formatting, the per-user rate limiter, routing by attachment type, report buttons and chat allow-lists, settings, the lightweight local scorer and its verdict bands, and the command handlers.

---

## 7. How to reproduce

Commands are the same on Windows, macOS and Linux. Set up the backend and frontend first ([`functional-ui-models-backend/README.md`](../../functional-ui-models-backend/README.md)).

```bash
# Backend (from functional-ui-models-backend/backend, with its virtual environment active)
pytest -q --cov=app --cov-report=term

# Web app (from functional-ui-models-backend/frontend)
npm ci
npm test

# Chrome extension (from Browser_Extension/backend)
npm test

# Telegram bot (from telegram-bot, in the bot's own virtual environment)
pytest tests/test_units.py
```

The optional evidence and ONNX tests skip unless their libraries are installed (`requirements-evidence.txt`, `requirements-onnx.txt`); the AASIST and SyncNet reference tests skip unless their weights are downloaded (`python -m scripts.download_models --aasist --syncnet`).

---

## 8. Files in this folder

| File | Contents |
|---|---|
| `README.md` | This report |
| `results/backend-unit.csv` | The 500 backend unit tests: sub-system, test id, outcome, duration |
| `results/clients-unit.csv` | Web app, extension and bot unit tests with outcomes |
