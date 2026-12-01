# Full-Repository Regression Testing Report (`main` Baseline)

**Project:** Mad-Eye Moody Lens (MML) — Multi-Modal Deepfake Detection & Digital Forensics Platform  
**Tested Baseline:** `origin/main` (`21ce9d6`, synced on local branch `vedant-dev`)  
**Date:** December 1, 2026  
**Scope:** Whole-repository automated regression pass (Backend, Web Frontend, Chrome Browser Extension, and Telegram Bot)  
**Overall Outcome:** **347 automated tests passed, 0 test failures**, with **1 static type-check failure (`mypy`, 9 errors)**, **5 environment-gated E2E tests skipped**, and **2 local environment gaps** (Telegram Bot dependencies & Docker unavailable on this test machine).

---

## 1. Why We Ran This Regression Test

Over the past two months, multiple teammates contributed major features, refactors, security fixes, and documentation updates across four different sub-projects in the repository:

1. **Backend API & Workers** (`functional-ui-models-backend/backend`)
2. **Web Frontend** (`functional-ui-models-backend/frontend`)
3. **Chrome Browser Extension** (`Browser_Extension`)
4. **Telegram Bot** (`telegram-bot`)

Before wrapping up or merging the next wave of open pull requests, we wanted a clear, honest health check of the entire `main` codebase as it stands today. In plain terms, we wanted to answer three questions:

- *Do the existing features across every sub-project still work properly together?*
- *Did recent merges and cleanups accidentally break any contracts, builds, or security rules?*
- *What parts of the system are genuinely verified right now, and where do we still have blind spots?*

---

## 2. Executive Summary at a Glance

| Component / Check | Tooling Used | Result | What Actually Ran |
| :--- | :--- | :--- | :--- |
| **Backend Automated Tests** | `pytest` (Python 3.9.6) | **106 Passed, 0 Failed** | Core API, Auth/RBAC, Security Remediation, Duplicate Detection, Audio/Video pipelines, Real PyTorch Face/Grad-CAM paths |
| **Backend Code Linting** | `ruff` | **Passed (0 issues)** | Style, import, and static lint rules across `app`, `tests`, and `scripts` |
| **Frontend–Backend Contract Parity** | `scripts.check_parity` | **Passed** | Verified model IDs, file-size limits, verdict bands, frame counts, and JSON schemas match |
| **Backend Static Type Checking** | `mypy` | **Failed (9 errors in 4 files)** | Type annotations across 43 backend source files |
| **Frontend Unit Tests** | Node.js Test Runner (`node --test`) | **93 Passed, 0 Failed** | SHA-256 hashing, EXIF/GPS validation, batch duplicate rules, forensic reports, ZeroTrue audio normalizer |
| **Frontend Production Build** | `tsc --noEmit` + Vite | **Passed (1,285 modules)** | Full TypeScript check and production bundle compilation |
| **Chrome Extension Tests** | Node.js Test Runner (`node --test`) | **148 Passed, 5 Skipped, 0 Failed** | Service worker, audio capture, C2PA WASM provenance, video evidence & banner dedup (5 live-server E2E tests skipped) |
| **Telegram Bot Tests** | `pytest` | **Not Run (Env Error)** | Collection stopped: `python-telegram-bot` (`telegram`) is not installed in the local test environment |
| **Docker Image Build** | Docker | **Not Run (Env Missing)** | `docker` CLI is not installed on this local machine |

---

## 3. Plain-English Walkthrough: What We Tested & What Happened

### A. Backend API, Security & Deepfake Pipelines (`functional-ui-models-backend/backend`)

#### What we tested and how
Using `pytest`, `ruff`, `mypy`, and our custom contract checker (`scripts.check_parity`), we verified both the public API behavior and internal safety rules:

- **Core Detection & API Contracts (22 tests in `test_api.py`):**
  - Checked that anyone can check `/api/v1/health`, `/models`, and `/ready`, and that readiness correctly drops when workers aren't reporting heartbeats.
  - Verified image uploads return scores and Grad-CAM heatmaps when faces exist (and skip heatmaps cleanly when no face is found).
  - Tested defensive upload checks: invalid file types, oversized files, 0-byte empty files, and malicious "pixel bomb" images are all cleanly rejected.
  - Tested audio window scoring, asynchronous video job creation (`202 Accepted`), status polling, job cancellation, rate limiting, full-queue handling, and the 7-day data retention sweep.
- **Authentication & Role-Based Access Control (11 tests in `test_auth.py`):**
  - Verified that unauthenticated ("zero-login") public users can still scan images without being blocked.
  - Checked user login, JWT generation, token refresh, OAuth callbacks, sovereign `.gov`/`.gov.in` domain validation, and RBAC restrictions.
- **Security Hardening (29 tests in `test_security_remediation.py`):**
  - Confirmed attackers cannot self-register as `admin` or `govt_officer` (privilege escalation blocked).
  - Verified per-user random password salts, backward-compatible login for legacy salts, database persistence/uniqueness, Redis-backed JWT logout blacklisting (`jti` revocation), fail-closed Redis behavior, strict startup JWT secret checks, RS256 Google OAuth signature verification, and production lockdown of mock OAuth & demo secrets.
- **Duplicate Image Detection (11 tests in `test_duplicate_detector.py`):**
  - Verified perceptual hashing (`pHash`) catches exact, resized, and brightness-adjusted duplicates while separating unrelated images, and enforces the 2–20 file / 200 MB batch limits.
- **System Integration & Real Media Processing (6 tests in `test_integration.py` + 4 tests in `test_real_face_model.py`):**
  - Confirmed OpenAPI never defines duplicate route+method pairs and CORS allows Chrome extension origins while blocking untrusted websites.
  - Generated real MP4 clips with `ffmpeg` to prove missing or silent audio tracks are skipped while audible tracks are scored.
  - Ran the real PyTorch `EfficientNet-B0` + OpenCV + Grad-CAM code path (using temporary weights on disk) to confirm SHA-256 weight verification, batch scoring, and clean Grad-CAM hook teardown.
- **Unit Invariants & ZeroTrue Audio (23 tests in `test_units.py` & `test_zerotrue_audio.py`):**
  - Verified label-map self-checks, score aggregation, greyscale-only heatmaps (no raw image pixels leaked), thread-safe detector registry creation, and ZeroTrue audio scoring.

#### What happened
- **`pytest`:** All **106 tests passed** in 5.41 seconds (with 18 minor Pillow 13 deprecation warnings in `pipelines.py` about the `mode="L"` argument).
- **`ruff`:** **Clean pass** across app, tests, and scripts.
- **`check_parity`:** **Passed** — backend and frontend agree completely on models, size limits, verdict thresholds, and schemas.
- **`mypy`:** **Failed with 9 type errors across 4 files:**
  1. `app/services/zerotrue_audio.py`: missing `types-requests` type stub package.
  2. `app/services/heartbeat.py`, `app/services/jobs.py`, and `app/services/dispatch.py`: Redis client calls are typed as returning `Awaitable | sync_value`, causing mypy `[arg-type]` and `[union-attr]` errors.

---

### B. Web Frontend (`functional-ui-models-backend/frontend`)

#### What we tested and how
Using Node's built-in test runner (`npm test`), TypeScript (`tsc --noEmit`), and Vite (`npm run build`), we tested all client-side forensic utilities and verified the production web build:

- **EXIF, GPS & Magic-Byte File Validation (`exif-gps`, `exif-validation`, `exif-metadata`):**
  - Checked binary magic-byte detection for JPEG, PNG, WebP, and TIFF (little-endian and big-endian), ensuring renamed non-image files, 0-byte files, and >50 MB uploads are caught locally.
  - Tested GPS DMS-to-decimal conversion across all hemispheres (N/S/E/W), bounds checking, exposure/aperture/focal-length formatting, clean handling of files with zero EXIF metadata, and JSON export.
- **SHA-256 Fingerprinting & Comparison (`sha256`, `comparison`):**
  - Verified exact matching, case-insensitivity, whitespace/`0x` trimming, and descriptive error handling on invalid hashes.
- **Duplicate Batch Rules, External Providers, ZeroTrue Audio & Forensic Reports:**
  - Verified client-side batch validation (2–20 files, 200 MB cap), HTTPS enforcement on remote external endpoints (while allowing `localhost`), credential-in-URL rejection, ZeroTrue audio score normalization, and structured forensic PDF/manifest report logic.
- **Typecheck & Production Bundle:**
  - Compiled the full React + TypeScript + Vite application (`npm run build`).

#### What happened
- **`npm test`:** All **93 tests passed** in ~0.31 seconds with 0 failures and 0 skips.
- **`npm run build`:** TypeScript passed with 0 errors and Vite bundled **1,285 modules** cleanly in 1.38 seconds.

---

### C. Chrome Browser Extension (`Browser_Extension/backend`)

#### What we tested and how
Using Node's test runner (`npm test`) with Chrome extension API mocks and real C2PA provenance tools (`c2patool` + WASM SDK), we tested:

- **MV3 Background Service Worker & Provider Readiness:**
  - Verified installation defaults, legacy config migration, strict separation between image/video/audio histories, concurrency throttling (max 3 simultaneous video scans), and blocking private/local URLs before sending them to external APIs.
  - Tested 4-state API key readiness (`not_configured`, `unverified`, `verified`, `invalid`) and race-condition safety when saving or changing keys mid-flight.
- **Tab Audio Capture & ZeroTrue / BitMind Video Workflows:**
  - Verified error cleanup on missing tab permissions, closing idle capture sessions across tabs, BitMind S3 presigned uploads (>10 MB), HTTP 403 source restriction messages, and ZeroTrue fallback from URL fetch to file upload.
- **C2PA Cryptographic Provenance Verification:**
  - Tested real WASM SDK vs. `c2patool` consistency across signed, untrusted, corrupted-signature, binding-mismatch, and stripped images.
  - Fuzz-tested truncated files, compression bombs, hostile strings, and 8 MiB size caps so malformed metadata never crashes or fakes a "verified" badge.
- **Video Evidence & Banner Deduplication:**
  - Verified webpage video players never get duplicate overlay banners during rapid scrolling, DOM mutations, or YouTube SPA navigation.
  - Verified video evidence panels never fabricate timestamps, reject mismatched/cached seek controls, and safely sanitize exported JSON and CSV files (preventing CSV formula injection).

#### What happened
- **`npm test`:** **148 passed, 0 failed, 5 skipped** in ~2.25 seconds.
- **Why 5 skipped:** The 5 tests in `e2e-server.test.mjs` intentionally skip unless `MML_E2E_URL` is set to a live running Moody Lens backend server.

---

### D. Telegram Bot (`telegram-bot`) & Docker Verification

#### What happened
- **Telegram Bot (`pytest tests/test_units.py`):** Could not start on this machine because `python-telegram-bot` (`telegram`) is not installed inside the shared backend virtual environment, and `telegram-bot` does not have a local `.venv` yet.
- **Docker Build:** Could not run because Docker is not installed on this local machine.

---

## 4. What We Learned From This Regression Test

Running the full suite across `main` gave us five clear, actionable takeaways:

1. **Core logic and builds across the codebase are solid:**  
   347 automated tests passed with **zero functional test failures** across the Backend, Frontend, and Chrome Extension, and the backend/frontend API contract (`check_parity`) is completely synchronized.
2. **There is a real static-typing (`mypy`) regression on `main` that needs fixing:**  
   `mypy` failed with **9 errors** (`types-requests` missing + sync/async `Awaitable` Redis typing mismatches in `heartbeat.py`, `jobs.py`, and `dispatch.py`). Because `ci.yml` runs `mypy` on pull requests, this can block CI pipelines until resolved.
3. **CI currently skips Frontend unit tests (`npm test`):**  
   In `.github/workflows/ci.yml`, the `frontend-ci` job runs `npm run build`, which checks TypeScript and bundling, **but does not run `npm test`**. Adding `npm test` to `frontend-ci` will automatically protect those 93 EXIF/SHA-256/forensic tests on every PR.
4. **Mocks and stubs don't test everything:**  
   Backend `pytest` runs against **stub ML detectors, SQLite, eager Celery, and `fakeredis`**. Passing all 106 backend tests proves our *routing, validation, auth, security, and logic* work—but it does **not** replace testing with live PostgreSQL, Redis, real HuggingFace model weights, or clicking through the React UI in a browser.
5. **Two local test environments still need setup to complete 100% of the checklist:**  
   Creating a virtual environment inside `telegram-bot/` (Python 3.11+ with `requirements.txt` & `requirements-dev.txt`) and running a live backend instance with `MML_E2E_URL` will unlock the remaining Telegram Bot tests and the 5 skipped Chrome Extension live-server E2E tests.

---

## 5. Recommended Next Steps

1. **Fix the 9 `mypy` errors** (`types-requests` in dev dependencies + clean Redis client type annotations in `heartbeat.py`, `jobs.py`, and `dispatch.py`) and update the Pillow `Image.fromarray(..., mode="L")` call before Pillow 13.
2. **Add `npm test` to `frontend-ci`** in `.github/workflows/ci.yml` so all 93 frontend unit tests run automatically on every PR.
3. **Run the remaining unverified checks before final demo/release:**
   - Set up `telegram-bot/.venv` and run `pytest tests/test_units.py` + `tests/test_against_host.py`.
   - Start the live stack (local 4-terminal setup or Docker Compose) and run `MML_E2E_URL=http://127.0.0.1:8000 npm test` in `Browser_Extension/backend`.
   - Perform a short manual GUI walkthrough (image, audio, video upload, Grad-CAM heatmap overlay, and Chrome extension side-panel scan).
