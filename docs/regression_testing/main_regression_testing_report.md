# Regression Testing Report — Mad-Eye Moody Lens (`main`)

**Project:** Mad-Eye Moody Lens (MML) — Multi-Modal Deepfake Detection & Digital Forensics Platform  
**Scope:** Full `main` repository (Backend API & Workers, Web Frontend, Chrome Browser Extension, and Telegram Bot)

---

## 1. Executive Summary

| Component / Check | Framework / Tooling | Result | Scope Covered |
| :--- | :--- | :--- | :--- |
| **Backend Automated Suite** | `pytest`, FastAPI `TestClient`, `fakeredis`, SQLite, eager Celery, `torch`, `cv2`, `ffmpeg` | **106 Passed, 0 Failed** | Core API routes, Auth/RBAC, Security hardening, Duplicate detection, Audio/Video pipelines, Real PyTorch face/Grad-CAM paths |
| **Backend Code Quality (Lint)** | `ruff` | **Passed (0 issues)** | Static lint and style checks across `app`, `tests`, and `scripts` |
| **Backend–Frontend Parity** | `scripts.check_parity` | **Passed** | Schema fields, model IDs, file-size caps, frame counts, and verdict bands |
| **Backend Static Type Checking** | `mypy` | **Failed (9 errors in 4 files)** | Type verification across 43 backend source files |
| **Frontend Unit Suite** | Node.js Test Runner (`node --test`) | **93 Passed, 0 Failed** | SHA-256 hashing, EXIF/GPS validation, batch duplicate rules, forensic reports, external providers, ZeroTrue audio |
| **Frontend Production Build** | TypeScript (`tsc --noEmit`) + Vite | **Passed (1,285 modules)** | Type checking and production bundle compilation |
| **Chrome Extension Suite** | Node.js Test Runner (`node --test`), Chrome mocks, WASM + `c2patool` | **148 Passed, 5 Skipped, 0 Failed** | MV3 background worker, tab audio capture, C2PA provenance verification, video evidence, DOM banner deduplication |
| **Telegram Bot Suite** | `pytest`, `httpx`, `python-telegram-bot` | **Not Executed (Env)** | Blocked during test collection (`telegram` package not installed in test environment) |
| **Docker Build Verification** | Docker | **Not Executed (Env)** | Docker runtime unavailable in test environment |

---

## 2. Component-Level Test Coverage & Results

### 2.1 Backend (`functional-ui-models-backend/backend`)

The backend suite exercises API endpoints, security controls, database persistence, media preprocessing, and ML detector interfaces:

* **Core Detection & API Lifecycle (`test_api.py` — 22 tests):**
  * Verified health, model listing, worker heartbeat readiness (`/ready`), image analysis with Grad-CAM heatmaps, and graceful handling when images contain no faces.
  * Verified rejection of invalid MIME types, oversized uploads, 0-byte files, and pixel-bomb images.
  * Verified audio window scoring, asynchronous video job queueing (`202 Accepted`), status polling, job cancellation, rate limiting, queue capacity limits, and the 7-day retention sweep.
* **Authentication & Access Control (`test_auth.py` — 11 tests):**
  * Verified zero-login public image analysis remains accessible without credentials.
  * Verified user login, JWT issuance and refresh, RBAC role enforcement, user registration, OAuth provider callbacks, and `.gov` / `.gov.in` domain validation.
* **Security Remediation (`test_security_remediation.py` — 29 tests):**
  * Verified prevention of privilege escalation during public registration (privileged roles rejected with HTTP 403).
  * Verified per-user random cryptographic password salts, backward-compatible verification of legacy salts, SQLAlchemy persistence and uniqueness constraints, Redis-backed JWT `jti` revocation on logout, fail-closed Redis behavior, startup JWT secret validation, RS256 Google OAuth JWKS signature verification, and production lockdown of mock OAuth and demo credentials.
* **Duplicate Image Detection (`test_duplicate_detector.py` — 11 tests):**
  * Verified perceptual hashing (`pHash`) detects exact, resized, and brightness-modified duplicates while distinguishing unrelated images, and enforces the 2–20 file and 200 MB batch limits.
* **System Integration & Media Processing (`test_integration.py` — 6 tests; `test_real_face_model.py` — 4 tests):**
  * Verified OpenAPI route uniqueness and strict CORS policy (extension origins permitted; arbitrary websites blocked).
  * Used `ffmpeg`-generated MP4 clips to confirm silent and missing audio tracks are skipped while audible tracks are scored.
  * Exercised real PyTorch `EfficientNet-B0` loading, SHA-256 weight checksum verification, batch crop scoring, and clean Grad-CAM hook teardown.
* **Unit Invariants & ZeroTrue Audio (`test_units.py` — 20 tests; `test_zerotrue_audio.py` — 3 tests):**
  * Verified label-map self-checks, verdict threshold alignment, score aggregation, greyscale-only Grad-CAM outputs, thread-safe singleton registry initialization, and ZeroTrue audio service integration.

**Results:**
* `pytest`: **106 passed, 0 failed** (18 Pillow 13 deprecation warnings in `app/services/pipelines.py` on `Image.fromarray(..., mode="L")`).
* `ruff`: **All checks passed.**
* `scripts.check_parity`: **Passed** (backend and frontend contracts match).
* `mypy`: **Failed with 9 errors in 4 files:**
  * `app/services/zerotrue_audio.py`: missing `types-requests` stub package.
  * `app/services/heartbeat.py`, `app/services/jobs.py`, and `app/services/dispatch.py`: Redis client `Awaitable` union type mismatches.

---

### 2.2 Web Frontend (`functional-ui-models-backend/frontend`)

The frontend suite validates client-side forensic utilities, input sanitization, and build integrity:

* **EXIF, GPS & File Validation (`exif-gps`, `exif-validation`, `exif-metadata`):**
  * Verified binary magic-byte detection (JPEG, PNG, WebP, TIFF little/big-endian) and rejection of renamed non-image files, empty files, and >50 MB files.
  * Verified GPS DMS-to-decimal conversion, coordinate bounds checks, metadata formatting, handling of EXIF-free images, and structured JSON export.
* **Hashing & Comparison (`sha256`, `comparison`):**
  * Verified SHA-256 computation, case-insensitive comparison, whitespace/`0x` normalization, and invalid-hash error reporting.
* **Batch Rules, External Providers, Audio & Reports (`duplicateDetector`, `externalProvider`, `zerotrueAudio`, `forensicReport`, `manifest`):**
  * Verified batch validation (2–20 files, 200 MB cap), HTTPS enforcement for remote external endpoints, rejection of URL-embedded credentials, ZeroTrue audio normalization, and forensic PDF/manifest report generation.
* **Type Check & Bundle (`npm run build`):**
  * Executed `tsc --noEmit` and Vite production bundling.

**Results:**
* `npm test`: **93 passed, 0 failed, 0 skipped.**
* `npm run build`: **Passed** (`1,285` modules transformed cleanly).

---

### 2.3 Chrome Browser Extension (`Browser_Extension/backend`)

The extension suite tests background orchestration, media capture, cryptographic provenance, and UI state safety:

* **Service Worker & Provider Readiness (`background`, `provider-readiness`, `audio-manager`, `image-batch`):**
  * Verified config defaults and migration, separation of image/video/audio scan histories, concurrency limit of 3 simultaneous video scans, private-IP SSRF blocking, 4-state API key readiness (`not_configured`, `unverified`, `verified`, `invalid`), tab audio capture cleanup, and CSV export with formula-injection protection.
* **C2PA Cryptographic Provenance (`provenance-*`):**
  * Verified consistency between the browser WASM SDK and `c2patool` across signed, untrusted, corrupted-signature, binding-mismatch, and stripped assets.
  * Verified resilience against truncated inputs, compression bombs, hostile strings, and 8 MiB fetch limits.
* **Video Evidence & Banner Deduplication (`video-banner-dedup`, `video-evidence-provider`, `video-report*`, `video-sidepanel-state`):**
  * Verified single-banner enforcement during scrolling, DOM mutations, and SPA navigation.
  * Verified strict timestamp/seek validation, race-condition safety on request cancellation, and safe JSON report export.
* **ZeroTrue Integration (`zerotrue-api`, `zerotrue-normalizer`):**
  * Verified ZeroTrue URL/file API requests, private-URL rejection, and response normalization.

**Results:**
* `npm test`: **148 passed, 0 failed, 5 skipped.** The 5 skipped tests belong to `e2e-server.test.mjs`, which requires a live backend URL via `MML_E2E_URL`.

---

### 2.4 Telegram Bot (`telegram-bot`)

The Telegram Bot suite (`test_units.py` and `test_against_host.py`) covers API error passthrough, timeout job cancellation, rate limiting, group result privacy, sender-bound downloadable report buttons, lightweight fallback scoring, and host `/api/v1` contract verification.

**Results:**
* Test collection halted due to a missing `telegram` (`python-telegram-bot`) dependency in the active Python environment.

---

## 3. Key Findings & Conclusions

1. **Core Application & Contract Stability Verified:**  
   All **347 executed automated tests** across the backend, frontend, and browser extension passed with **0 test failures**, and backend–frontend contract parity (`check_parity`) passed without discrepancies.
2. **Backend Static Type-Checking Defect (`mypy`):**  
   `mypy` reported 9 errors across 4 backend files (`zerotrue_audio.py`, `heartbeat.py`, `jobs.py`, `dispatch.py`). Adding `types-requests` and resolving the Redis client sync/async union annotations will restore a clean `mypy` pass.
3. **CI Coverage Gap on Frontend Unit Tests:**  
   In `.github/workflows/ci.yml`, the `frontend-ci` job runs `npm run build` (`tsc --noEmit` and Vite) but does not execute `npm test`. Adding `npm test` to CI will ensure the 93 frontend unit tests run automatically on every pull request.
4. **Scope Boundaries (Stubs vs. Live Environment):**  
   Automated backend suites rely on stub detectors, in-memory SQLite, eager Celery, and `fakeredis`; extension tests mock Chrome APIs and skip `e2e-server.test.mjs` without a live server. Full-stack verification with live PostgreSQL, Redis, downloaded ML weights, Telegram Bot dependencies, and manual browser UI testing remains complementary to this automated pass.
