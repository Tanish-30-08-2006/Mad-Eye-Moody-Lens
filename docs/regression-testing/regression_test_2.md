# Regression Testing Report 2 — Mad-Eye Moody Lens (`main`)

**Project:** Mad-Eye Moody Lens (MML) — Multi-Modal Deepfake Detection & Digital Forensics Platform  
**Scope:** Updated `main` repository (Backend API & Workers, Web Frontend, Chrome Browser Extension, and Telegram Bot)

---

## 1. Executive Summary

| Component / Check | Framework / Tooling | Result | Scope Covered |
| :--- | :--- | :--- | :--- |
| **Backend Automated Suite** | `pytest`, FastAPI `TestClient`, `fakeredis`, SQLite, eager Celery, `torch`, `cv2`, `ffmpeg` | **106 Passed, 0 Failed** | Core API routes, Auth/RBAC, Security hardening, Duplicate detection, Audio/Video pipelines, Real PyTorch face/Grad-CAM paths |
| **Backend Code Quality (Lint)** | `ruff` | **Passed (0 issues)** | Static lint and style checks across `app`, `tests`, and `scripts` |
| **Backend–Frontend Parity** | `scripts.check_parity` | **Passed** | Schema fields, model IDs, file-size caps, frame counts, and verdict bands |
| **Backend Static Type Checking** | `mypy` | **Failed (9 errors in 4 files)** | Type verification across 43 backend source files |
| **Frontend Unit Suite** | Node.js Test Runner (`node --experimental-strip-types --test`) | **130 Passed, 0 Failed** | All 14 test suites including File Signature Analyzer, Hex Viewer, Multi-Model Registry, Navigation Sync, EXIF/GPS, SHA-256, and Forensic Reports |
| **Frontend Production Build** | TypeScript (`tsc --noEmit`) + Vite | **Passed (1,334 modules)** | Full TypeScript verification and production bundle compilation |
| **Chrome Extension Suite** | Node.js Test Runner (`node --test`), Chrome mocks, WASM + `c2patool` | **186 Passed, 5 Skipped, 0 Failed** | Service worker, multi-model registry, audio visuals/security, bounded media downloads, URL privacy/cache, C2PA provenance, Grad-CAM/sidepanel regressions, video banner deduplication |
| **Telegram Bot Suite** | `pytest`, `httpx`, `python-telegram-bot` | **Not Executed (Env)** | Blocked during collection (`telegram` package not installed in test environment) |
| **Docker Build Verification** | Docker | **Not Executed (Env)** | Docker runtime unavailable in test environment |

**Combined Executed Automated Tests:** **422 passed, 0 failed** (plus 5 environment-gated live-server extension E2E tests skipped).

---

## 2. Component-Level Test Coverage & Results

### 2.1 Backend (`functional-ui-models-backend/backend`)

The backend suite verifies REST API contracts, security enforcement, database persistence, media preprocessing, and ML inference wrappers:

* **Core Detection & API Lifecycle (`test_api.py` — 22 tests):**
  * Verified health, model registry listing, worker heartbeat readiness (`/ready`), image analysis with Grad-CAM heatmaps, and graceful handling when no face is detected.
  * Verified rejection of unsupported MIME types, oversized uploads, empty 0-byte files, and pixel-bomb images.
  * Verified audio window scoring, asynchronous video job queueing (`202 Accepted`), status polling, job cancellation, rate limiting, queue capacity limits, and the 7-day retention sweep.
* **Authentication & Access Control (`test_auth.py` — 11 tests):**
  * Verified public zero-login image analysis remains accessible without authentication.
  * Verified login, JWT issuance/refresh, RBAC restrictions, registration, OAuth callbacks, and `.gov` / `.gov.in` domain validation.
* **Security Remediation (`test_security_remediation.py` — 29 tests):**
  * Verified privilege-escalation rejection on public registration (`403 Forbidden`), per-user random password salts with legacy salt compatibility, PostgreSQL/SQLAlchemy uniqueness enforcement, Redis JWT `jti` logout revocation, fail-closed Redis behavior, startup JWT secret enforcement, RS256 Google OAuth JWKS verification, and production lockdown of mock OAuth and demo accounts.
* **Duplicate Image Detection (`test_duplicate_detector.py` — 11 tests):**
  * Verified perceptual hashing (`pHash`) across exact, resized, and brightness-adjusted images and enforced 2–20 file / 200 MB batch limits.
* **System Integration & Real Media Processing (`test_integration.py` — 6 tests; `test_real_face_model.py` — 4 tests):**
  * Verified OpenAPI route uniqueness, Chrome extension CORS rules, `ffmpeg`-generated MP4 silent vs. audible audio track handling, PyTorch `EfficientNet-B0` loading, SHA-256 checksum enforcement, and Grad-CAM hook cleanup.
* **Unit Invariants & ZeroTrue Audio (`test_units.py` — 20 tests; `test_zerotrue_audio.py` — 3 tests):**
  * Verified label-map self-checks, verdict bands, score aggregation, greyscale-only heatmaps, thread-safe registry initialization, and ZeroTrue audio integration.

**Results:**
* `pytest`: **106 passed, 0 failed** (18 Pillow 13 deprecation warnings in `app/services/pipelines.py` on `Image.fromarray(..., mode="L")`).
* `ruff`: **All checks passed.**
* `scripts.check_parity`: **Passed.**
* `mypy`: **Failed with 9 errors in 4 files:**
  * `app/services/zerotrue_audio.py`: missing `types-requests` stub package.
  * `app/services/heartbeat.py`, `app/services/jobs.py`, and `app/services/dispatch.py`: Redis client `Awaitable` union type mismatches.

---

### 2.2 Web Frontend (`functional-ui-models-backend/frontend`)

Following the UI redesign and addition of new forensic utilities, the frontend suite now runs **14 `.test.mjs` suites** (executed with `node --experimental-strip-types --test`):

* **File Signature Analyzer (`fileSignatureAnalyzer.test.mjs`):**
  * Verified magic-byte signature identification, extension parsing, filename sanitization, ZIP container validation, and Hex Viewer navigation handoff requests.
* **Hex Viewer (`hexViewer.test.mjs`):**
  * Verified byte/offset hexadecimal formatting, printable ASCII rendering, row alignment, window clamping, pagination ranges, and offset search parsing.
* **Multi-Model External Provider Registry (`multiModelRegistry.test.mjs` & `externalProvider.test.mjs`):**
  * Verified provider profile CRUD, duplicate name handling, legacy config migration, URL/HTTPS validation, credential-in-URL rejection, and external model calling/verification.
* **Navigation & History Sync (`navigationSync.test.mjs`):**
  * Verified URL hash/pathname resolution on initial load and refresh (`#analyse`, `#file-signature-analyzer`, etc.) and browser history state synchronization.
* **EXIF, GPS, SHA-256, Duplicate Batch, Audio & Forensic Reports (`exif-*`, `sha256`, `comparison`, `duplicateDetector`, `zerotrueAudio`, `forensicReport`, `manifest`):**
  * Verified binary magic-byte validation, GPS DMS conversion, EXIF metadata normalization, SHA-256 matching, 2–20 file / 200 MB batch rules, ZeroTrue audio normalization, and forensic report generation.
* **Type Check & Production Bundle (`npm run build`):**
  * Verified strict TypeScript compilation (`tsc --noEmit`) and Vite production bundling across the redesigned UI.

**Results:**
* `npm test`: **130 passed, 0 failed, 0 skipped.**
* `npm run build`: **Passed** (`1,334` modules transformed cleanly).

---

### 2.3 Chrome Browser Extension (`Browser_Extension/backend`)

The extension suite validates background service-worker orchestration, security safeguards, provenance verification, and sidepanel/overlay regressions:

* **Multi-Model Registry & Routing (`multi-model-registry.test.mjs`):**
  * Verified `AudioProviderEngine` security rules, idempotent legacy config migration, secret isolation across modalities, and active image/audio/video profile routing.
* **Audio Visuals, Security & Verdict Parsing (`audio-security-and-verdicts.test.mjs`, `audio-visuals.test.mjs`, `audio-manager.test.mjs`):**
  * Verified ZeroTrue audio verdict classification without fabricating missing probabilities, silence/`no_speech` detection, HTML injection prevention, waveform envelope calculation, and 0–8 kHz STFT spectrogram rendering.
* **Bounded Downloads & URL Privacy (`bounded-download.test.mjs`, `url-privacy-and-cache.test.mjs`):**
  * Verified streaming size-cap enforcement (canceling oversized streams mid-transfer), private-host SSRF blocking (`redirect: error`), query/credential sanitization in URLs, SHA-256 opaque cache keys, and legacy storage cleanup.
* **Sidepanel & Grad-CAM Regressions (`pr231-review-regressions.test.mjs`, `video-banner-dedup.test.mjs`, `video-report*.test.mjs`, `video-sidepanel-state.test.mjs`):**
  * Verified absence of duplicate DOM IDs in `sidepanel.html`, clear error guidance when audio providers are unconfigured, stale Grad-CAM response rejection after newer scans or clears, audio PCM cleanup between scans, server-test isolation without mutating saved state, and video banner deduplication during source changes and SPA navigation.
* **C2PA Cryptographic Provenance & Batch Scanning (`provenance-*.test.mjs`, `image-batch.test.mjs`, `provider-readiness.test.mjs`, `background.test.mjs`):**
  * Verified WASM SDK vs. `c2patool` consistency, fuzz/compression-bomb resilience, 4-state provider readiness, and CSV formula-injection protection.

**Results:**
* `npm test`: **186 passed, 5 skipped, 0 failed.** The 5 skipped tests belong to `e2e-server.test.mjs`, which requires a live backend URL via `MML_E2E_URL`.

---

### 2.4 Telegram Bot (`telegram-bot`)

The Telegram Bot suite (`test_units.py` and `test_against_host.py`) covers lightweight fallback scoring recalibration, API error passthrough, timeout job cancellation, rate limiting, group result privacy, sender-bound downloadable report buttons, and `/api/v1` host contract checks.

**Results:**
* Test collection halted because `python-telegram-bot` (`telegram`) is not installed in the active Python test environment.

---

## 3. Key Findings & Conclusions

1. **Strong Regression Stability Across Expanded Suites:**  
   All **422 executed automated tests** across the Backend (`106`), Web Frontend (`130`), and Chrome Extension (`186`) passed with **0 failures**. Both the redesigned Web Frontend (`1,334` modules) and the Backend–Frontend contract parity check (`check_parity`) passed cleanly.
2. **CI Coverage Improvement Confirmed:**  
   The `frontend-ci` workflow in `.github/workflows/ci.yml` now executes `npm test` (on Node 22) in addition to `npm run build`, closing the previous CI gap on frontend unit tests.
3. **Pre-Existing Backend `mypy` Errors Remain:**  
   The **9 `mypy` errors** across `zerotrue_audio.py`, `heartbeat.py`, `jobs.py`, and `dispatch.py` are still present and should be resolved (adding `types-requests` and fixing Redis `Awaitable` union types) so static type checking passes cleanly.
4. **Complementary Live & Visual Verification Needed:**  
   Automated suites use stub ML detectors, SQLite, `fakeredis`, and mocked Chrome APIs. Live-server integration tests (`MML_E2E_URL`), Telegram Bot execution inside its own virtual environment, Docker build verification, and manual UI inspection of the redesigned Frontend and Extension pages remain complementary checks.
