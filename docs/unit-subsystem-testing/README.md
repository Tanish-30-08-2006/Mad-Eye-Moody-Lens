# Unit and Sub-system Testing

**System:** Mad-Eye Moody Lens (backend, web app, Chrome extension, Telegram bot)
**Build tested:** `main` at `1348254` (after pull request #170)
**Run date:** 3 December 2026
**Environments:** a CPU-only developer laptop (8 GB RAM class; Python 3.12, Node.js 26); GitHub Actions Ubuntu and Windows runners for CI.

This report covers **unit and sub-system testing**: each sub-system of the [System Design Document](../system-design/system-design-document.md#5-subsystem-responsibilities) tested on its own. The joins between sub-systems, processes and clients are covered in the companion report, [Integration Testing](../integration-testing/README.md). Black-box API (JUnit), white-box, mutation, GUI, regression, EQA and non-functional testing are reported in the other folders of `docs/`.

---

## Contents

1. [Results at a glance](#1-results-at-a-glance)
2. [Sub-systems under test](#2-sub-systems-under-test)
3. [Approach](#3-approach)
4. [Results by sub-system](#4-results-by-sub-system)
5. [Backend code coverage](#5-backend-code-coverage)
6. [How to reproduce](#6-how-to-reproduce)
7. [Files in this folder](#7-files-in-this-folder)

---

## 1. Results at a glance

Results are grouped by the seven sub-systems of the System Design Document (section 5).

| Sub-system (System Design Document) | Tested code | Unit tests | Passed | Failed | Skipped |
|---|---|---:|---:|---:|---:|
| User Interfaces | Web app logic modules | 37 | 37 | 0 | 0 |
| Backend | API, validation, security, results services | 128 | 128 | 0 | 0 |
| Media Analysis | Detectors, evidence checks, explanations, verdicts, evaluation tooling | 349 | 349 | 0 | 0 |
| Task Management | Jobs, queues, events, batches, webhooks | 7 | 7 | 0 | 0 |
| Forensic Utilities | Duplicate detector (backend + web), SHA-256, EXIF, file signature, hex viewer | 112 | 112 | 0 | 0 |
| Database and Storage | Persistence, retention, migrations, result cache | 5 | 5 | 0 | 0 |
| Client Integrations | Chrome extension, Telegram bot | 230 | 225 | 0 | 5 * |
| **Total** | | **868** | **863** | **0** | **5** |

\* The 5 skipped extension tests are its live-server tests, which only run against a running API. They are reported in the [integration report](../integration-testing/README.md#43-clients-and-the-live-stack).

**No defects were found at this level.** Backend line coverage is **91.7 %** of 7,191 statements (section 5).

---

## 2. Sub-systems under test

The System Design Document divides the system into seven sub-systems and four logical layers. This table maps each sub-system to the code and tests that implement it, and to the finer **components** used in the result files.

| Sub-system | Responsibility (System Design Document) | Layer | Code | Components (as in `results/*.csv`) |
|---|---|---|---|---|
| **User Interfaces** | Accepts user input, supports file selection, and displays results | Presentation | `functional-ui-models-backend/frontend/src` (web app) | Audio workbench · External model calls · Multi-model registry and history · Navigation · ZeroTrue audio client |
| **Backend** | Receives requests and coordinates the required feature | Application | `backend/app/api`, `app/main.py`, `app/schemas.py`, `app/core` (validation, rate limits, auth, link fetching), results services | API, contract and errors · Upload validation, security and access · Receipts, monitoring and analytics |
| **Media Analysis** | Handles image, audio and video analysis | Domain and processing | `app/detectors`, `app/forensics` (evidence checks), `app/explain`, `app/services/pipelines.py`, `verdict.py`, `aggregate.py`; `bench/` | Detectors (model wrappers) · Evidence checks · Explanations · Verdict and score aggregation · Model evaluation tooling |
| **Task Management** | Manages longer-running background work | Application / infrastructure | `app/worker`, `app/services/jobs.py`, `dispatch.py`, `events.py`, `batches.py`, `webhooks.py` | Jobs, queues, events, batches and webhooks |
| **Forensic Utilities** | Duplicate detection through the backend, plus browser-based hash comparison, metadata inspection, file signature analysis and hex viewing | Domain and processing (backend and browser) | `app/services/duplicate_detector.py`; `frontend/src/features/forensic-utilities`, `frontend/src/components/DuplicateDetector` | Duplicate image detector (backend comparison, web client, PDF report) · SHA-256 generator and comparator · EXIF metadata viewer · File signature analyzer · Hex viewer |
| **Database and Storage** | Keeps job and result information and temporarily holds files during processing | Infrastructure | `app/db`, `migrations/`, `app/core/storage.py`, `app/services/results.py`, `app/services/cache.py` | Persistence, retention and migrations · Result cache |
| **Client Integrations** | Provides access through the Chrome extension and Telegram bot | Presentation | `Browser_Extension/backend`, `telegram-bot` | Chrome extension · Telegram bot |

Notes on the mapping:
- **"Evidence checks"** are the backend's forensic signals inside media analysis (Content Credentials, watermarks, metadata, compression and noise analysis, face tracks, lip-sync, pulse). They belong to **Media Analysis**; the **Forensic Utilities** sub-system is the set of user-facing tools listed in the System Design Document (section 2.2).
- The Chrome extension and the Telegram bot have their own interfaces, but the System Design Document places them in **Client Integrations**, so their tests are counted there, not under User Interfaces.
- **Database and Storage** tests live inside other test files. They were assigned to this sub-system individually: the 15 backend tests that check persistence, retention and purging, migrations, or that something is never stored, plus the result-cache tests (`test_cache.py`). The exact list is in `results/backend-unit.csv` and `../integration-testing/results/backend-in-process-integration.csv`.

---

## 3. Approach

```mermaid
flowchart LR
    U["Unit<br/>one function or class,<br/>stub models, no network"] --> SS["Sub-system<br/>the components of one sub-system<br/>through their public interfaces"]
    SS -. joins between sub-systems .-> I["Integration testing<br/>(separate report)"]
```

- **Unit vs integration** is decided per backend test from its fixtures. A test that uses the `client` (HTTP API) or `workers_up` fixture drives the Backend, Task Management, Media Analysis and Database and Storage sub-systems together, so it belongs to integration testing (201 tests). Every other backend test exercises its unit directly (500 tests, this report).
- **Isolation:** backend unit tests use stub detectors (fixed scores, no model weights), temporary storage and no network; client tests mock the browser (`chrome.*`) or Telegram APIs.
- **Tools:** `pytest` for the backend and the bot; `node --test` for the web app and the extension.

---

## 4. Results by sub-system

### 4.1 User Interfaces

Web app logic modules, `node --test` over `functional-ui-models-backend/frontend/tests`. The React screens are covered by the GUI tests in [`docs/gui-testing/`](../gui-testing/).

| Component | Test file | Cases | Result |
|---|---|---:|---|
| Audio workbench (signal processing, scoring windows, fine scan) | `audioWorkbench.test.mjs` | 8 | ✅ |
| External model calls (browser-direct, credential isolation) | `externalProvider.test.mjs` | 18 | ✅ |
| Multi-model registry and history (per-media model profiles) | `multiModelRegistry.test.mjs` | 6 | ✅ |
| Navigation | `navigationSync.test.mjs` | 3 | ✅ |
| ZeroTrue audio client | `zerotrueAudio.test.mjs` | 2 | ✅ |
| **Total** | | **37** | **✅ 37/37** |

### 4.2 Backend

`pytest` over `functional-ui-models-backend/backend/tests`.

| Component | Test files | Unit tests | Result |
|---|---|---:|---|
| API, contract and errors | `test_api`, `test_integration`, `test_hosting`, `test_bugfixes` | 34 | ✅ |
| Upload validation, security and access | `test_abuse`, `test_api_keys`, `test_auth`, `test_security_hardening`, `test_security_remediation`, `test_fetch` | 65 | ✅ |
| Receipts, monitoring and analytics | `test_receipts`, `test_monitoring`, `test_analytics`, `test_tracing` | 29 | ✅ |
| **Total** | | **128** | **✅ 128/128** |

Examples of what is checked: error bodies are `{"error": ...}` with no internals; the upload order 413 → 415 → 422; decompression-bomb and frame-rate limits; HMAC-keyed rate limits; API keys compared in constant time, and invalid keys refused rather than downgraded; link fetching refuses private, loopback and cloud-metadata addresses; role checks; receipts signed over canonical JSON and any edit detected; traces and metrics never carry file names or IPs; hosted-deployment settings (database URL, trusted client-IP header).

### 4.3 Media Analysis

| Component | Test files | Unit tests | Result |
|---|---|---:|---|
| Detectors (model wrappers) | `test_units`, `test_real_face_model`, `test_aasist`, `test_onnx_runtime`, `test_memory`, `test_zerotrue_audio` | 66 | ✅ |
| Evidence checks | `test_forensics`, `test_c2pa`, `test_watermark`, `test_known_fakes`, `test_temporal`, `test_lip_sync`, `test_rppg`, `test_evidence_api` | 117 | ✅ |
| Explanations | `test_explain`, `test_audio_explain`, `test_summary` | 66 | ✅ |
| Verdict and score aggregation | `test_aggregate` | 20 | ✅ |
| Model evaluation tooling | `bench/test_*`, `test_model_cards` | 80 | ✅ |
| **Total** | | **349** | **✅ 349/349** |

Examples: label maps refuse unmappable or inverted models; verdict bands; face weights refused on a SHA-256 mismatch; AASIST and SyncNet match the upstream reference results; ONNX export layout and parity; every evidence check on crafted inputs (valid and tampered Content Credentials, the SDXL watermark, generator metadata, spliced JPEGs, face tracks across frames, pulse-signal quality gates, known-fake hash matching); every explanation method, the faithfulness check and the "why this verdict" sentences; aggregation strategies with property-based tests (Hypothesis); benchmark metrics, datasets, perturbations and model-card generation (also run on Windows in CI).

### 4.4 Task Management

| Component | Test files | Unit tests | Result |
|---|---|---:|---|
| Jobs, queues, events, batches and webhooks | `test_events`, `test_webhooks`, `test_batch_url` | 7 | ✅ |
| **Total** | | **7** | **✅ 7/7** |

Most of this sub-system is about how the API, the queue and the workers work together, so most of its tests are integration tests (50, in the [integration report](../integration-testing/README.md#41-in-process-integration-backend)). The unit tests cover event names for the live progress stream, and webhooks: signing and verification, per-key secrets, callback-address rules (with DNS re-checked at delivery), bounded replies, and skipping expired jobs.

### 4.5 Forensic Utilities

| Component | Where it runs | Test file(s) | Cases | Result |
|---|---|---|---:|---|
| Duplicate image detector: comparison (SHA-256 + perceptual hash) | Backend | `backend/tests/test_duplicate_detector.py` | 11 | ✅ |
| Duplicate image detector: web client | Browser | `duplicateDetector.test.mjs` | 9 | ✅ |
| Duplicate image detector: PDF report | Browser | `forensicReport.test.mjs` | 12 | ✅ |
| SHA-256 generator and comparator (hashing, comparison, manifests) | Browser | `sha256.test.mjs`, `comparison.test.mjs`, `manifest.test.mjs` | 21 | ✅ |
| EXIF metadata viewer (GPS, metadata, file validation) | Browser | `exif-gps`, `exif-metadata`, `exif-validation` | 31 | ✅ |
| File signature analyzer | Browser | `fileSignatureAnalyzer.test.mjs` | 19 | ✅ |
| Hex viewer | Browser | `hexViewer.test.mjs` | 9 | ✅ |
| **Total** | | | **112** | **✅ 112/112** |

### 4.6 Database and Storage

| Component | Tests | Unit tests | Result |
|---|---|---:|---|
| Persistence, retention and migrations | migrations form one chain and match the models; an older database upgrades; retention defaults to 7 days; daily statistics and monitoring series respect their retention windows | 5 | ✅ |
| Result cache | `test_cache.py` (all integration-level) | 0 | — |
| **Total** | | **5** | **✅ 5/5** |

This sub-system is mostly exercised through the API (24 integration tests: retention sweeps and purges, the result cache keyed on configuration, user records and constraints, a receipt outliving its result, and checks that file names, prompts, EXIF, upload hashes and callback URLs are never stored), reported in the integration report.

### 4.7 Client Integrations

| Component | Tool | Cases | Passed | Skipped | Result |
|---|---|---:|---:|---:|---|
| Chrome extension (`Browser_Extension/backend/tests`, mocked `chrome.*`) | `node --test` | 191 | 186 | 5 * | ✅ |
| Telegram bot (`telegram-bot/tests/test_units.py`, fake Telegram API) | `pytest` | 39 | 39 | 0 | ✅ |
| **Total** | | **230** | **225** | **5** | ✅ |

\* The live-server tests; see the integration report.

- **Chrome extension:** service-worker message handling (24), provenance checks (49), video report and side panel (45), audio manager, security and visuals (17), provider readiness (13), image batch (9), URL privacy and caching (7), ZeroTrue (6), earlier-review regressions (6), bounded downloads (5), multi-model registry (4). The result file lists 190 cases: Node's JUnit export does not list one of the 191 tests that `npm test` counts.
- **Telegram bot:** API errors passed through verbatim, an unreachable API, video time-outs cancelling the job, result formatting, the per-user rate limiter, routing by attachment type, report buttons and chat allow-lists, settings, the lightweight local scorer and its verdict bands, and the command handlers.

---

## 5. Backend code coverage

All 701 backend tests (unit and in-process integration), `pytest --cov=app`. CI requires at least 85 %.

| Package | Sub-system | Statements | Covered |
|---|---|---:|---:|
| `app/api` | Backend | 435 | 88.0 % |
| `app/core` | Backend (validation, security), Database and Storage (`storage.py`) | 1,182 | 88.7 % |
| `app/schemas.py`, `app/main.py` | Backend | 381 | 97.6 % |
| `app/detectors` | Media Analysis | 1,141 | 93.2 % |
| `app/forensics` | Media Analysis (evidence checks) | 1,443 | 94.9 % |
| `app/explain` | Media Analysis | 269 | 99.6 % |
| `app/preprocessing` | Media Analysis | 116 | 94.0 % |
| `app/services` | Media Analysis, Task Management, Forensic Utilities, Database and Storage | 1,893 | 91.1 % |
| `app/worker` | Task Management | 210 | 67.6 % † |
| `app/db` | Database and Storage | 120 | 92.5 % |
| **All** | | **7,191** | **91.7 %** |

† Tests run Celery tasks eagerly, so the worker's start-up signal handlers (model loading in `celery_app.py`) and the infrastructure-error retry paths in `tasks.py` are not executed. The start-up path is exercised by every cross-process integration run, which coverage does not measure.

---

## 6. How to reproduce

Commands are the same on Windows, macOS and Linux. Set up the backend and frontend first ([`functional-ui-models-backend/README.md`](../../functional-ui-models-backend/README.md)).

```bash
# Backend, Media Analysis, Task Management, Database and Storage, duplicate detector
# (from functional-ui-models-backend/backend, with its virtual environment active)
pytest -q --cov=app --cov-report=term

# User Interfaces and browser Forensic Utilities (from functional-ui-models-backend/frontend)
npm ci
npm test

# Client Integrations: Chrome extension (from Browser_Extension/backend)
npm test

# Client Integrations: Telegram bot (from telegram-bot, in the bot's own virtual environment)
pytest tests/test_units.py
```

The optional evidence and ONNX tests skip unless their libraries are installed (`requirements-evidence.txt`, `requirements-onnx.txt`); the AASIST and SyncNet reference tests skip unless their weights are downloaded (`python -m scripts.download_models --aasist --syncnet`).

---

## 7. Files in this folder

| File | Contents |
|---|---|
| `README.md` | This report |
| `results/backend-unit.csv` | The 500 backend unit tests: sub-system, component, test id, outcome, duration |
| `results/clients-unit.csv` | Web app, extension and bot unit tests: sub-system, component, test id, outcome, duration |
