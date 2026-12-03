# Non-Functional Test Cases

Status vocabulary (used everywhere in this folder):

| Status | Meaning |
| --- | --- |
| **Passed** | Executed, and the requirement was met. The evidence is linked |
| **Failed** | Executed, and the requirement was **not** met. A finding is recorded in [findings.md](findings.md) |
| **Blocked** | Cannot run yet (needs hardware, credentials, an external service or a fix) |
| **Not tested** | In scope and runnable, but not executed yet |
| **Planned** | Procedure written. Waiting for the MacBook / real-model run |

Execution environments:

- **E1: Linux sandbox, stub detectors, in-process.** pytest with eager Celery, SQLite, fakeredis. Run on 2026-12-02. See [results/2026-12-02-linux-stub](results/2026-12-02-linux-stub/README.md).
- **E2: Linux sandbox, stub detectors, real processes.** redis-server, Celery worker (solo pool), uvicorn. Same date and folder.
- **E3: Tester's MacBook Air (macOS), real models**, Chrome. See [macos-manual-procedures.md](macos-manual-procedures.md).

Budgets on E1 are regression guards for the code around the models, not product response-time targets. Real response times come from E3.

---

## 1. Automated: backend (`functional-ui-models-backend/backend/tests/nonfunctional/`)

Run: `pytest -m nfr -o addopts="" -v` (also part of the normal `pytest` run in CI).

### 1.1 Performance (`test_nfr_performance.py`)

| ID | Requirement | Budget (E1) | Measured on E1 | Status |
| --- | --- | --- | --- | --- |
| NFR-PERF-01 | Liveness probe answers fast | p95 < 50 ms | p95 6.2 ms (n=200) | Passed |
| NFR-PERF-02 | `/models` and `/ready` (heartbeat scan) stay cheap | p95 < 100 ms | p95 7.0 / 6.5 ms | Passed |
| NFR-PERF-03 | Image request overhead without inference (incl. Grad-CAM PNG) | p95 < 500 ms | p95 32.4 ms (512×512) | Passed |
| NFR-PERF-04 | Audio request overhead, 30 s clip (ffprobe + 8 windows) | p95 < 1500 ms | p95 95.4 ms | Passed |
| NFR-PERF-05 | 9.7 MB image (just under the limit) validated in time | < 5000 ms | 141 ms | Passed |
| NFR-PERF-06 | 12 MB image refused with 413 without validation | < 5000 ms | 41.6 ms | Passed |
| NFR-PERF-07 | Job poll (`GET /jobs/{id}`) is cheap | p95 < 60 ms | p95 9.9 ms | Passed |

### 1.2 Reliability and recovery (`test_nfr_reliability.py`)

| ID | Requirement | Status |
| --- | --- | --- |
| NFR-REL-01 | 100 sequential image analyses: 100% success, no uploads or temp files left | Passed (100/100) |
| NFR-REL-02 | All worker heartbeats expire: 503 *still loading*, then recovery to 200 when workers return | Passed |
| NFR-REL-03 | One queue without a worker means not ready (each queue needs a worker) | Passed |
| NFR-REL-04 | Database unreachable: `/health` 200, `/ready` 503 with `database:false`, no 500 | Passed |
| NFR-REL-05 | Redis unreachable: `/health` 200, `/ready` 503 with `redis:false` | Passed |
| NFR-REL-06 | Unexpected worker exception gives a generic 500, upload deleted, next request succeeds | Passed |
| NFR-REL-07 | A transient Redis error is retried; the stored upload survives the retry and is deleted after it | Passed |
| NFR-REL-08 | A persistent DB error gives up after 2 retries (3 attempts) with a generic 500 | Passed |
| NFR-REL-09 | Grad-CAM failure keeps the verdict (`explanation_available=false`) | Passed |
| NFR-REL-10 | 5 sequential video jobs all reach `done` | Passed (5/5) |
| NFR-REL-11 | Concurrent `/ready` probes never report spurious 503 | **Failed**: 82/200 spurious 503 ([NFR-F04](findings.md#nfr-f04-ready-reports-storage-down-under-concurrent-probes)) |

### 1.3 Security and privacy (`test_nfr_security_privacy.py`)

| ID | Requirement | Status |
| --- | --- | --- |
| NFR-SEC-01 | Security headers (`nosniff`, `no-referrer`, `DENY`, `no-store`) and `X-Request-ID` on 200/404/405/422 | Passed |
| NFR-SEC-02 | Internal exception text (e.g. a DB URL) never reaches the client | Passed |
| NFR-SEC-03 | Client `X-Request-ID` truncated to 64 chars | Passed |
| NFR-SEC-04 | No CORS grant for web origins; extension origins allowed | Passed (see observation NFR-O01) |
| NFR-SEC-05 | `/docs`, `/openapi.json`, `/redoc` not served in production | Passed |
| NFR-SEC-06 | Malformed / traversal-style ids give a plain 404 `{"error"}` | Passed |
| NFR-SEC-07 | Content is sniffed: the declared name and MIME are ignored; HTML disguised as PNG gives 415 | Passed |
| NFR-SEC-08 | Rate limit cannot be bypassed by forging `CF-Connecting-IP` | **Failed** ([NFR-F02](findings.md#nfr-f02-rate-limit-can-be-bypassed-by-forging-client-ip-headers)) |
| NFR-SEC-09 | Production refuses the default client-hash secret | **Failed** ([NFR-F03](findings.md#nfr-f03-production-accepts-the-default-mml_client_hash_secret)) |
| NFR-PRIV-01 | Original file name appears in no DB row, stored file or log line | Passed |
| NFR-PRIV-02 | EXIF text from a photo is not copied into results or heatmaps | Passed |
| NFR-PRIV-03 | Rate-limit keys hold an HMAC, never the raw IP | Passed |
| NFR-PRIV-04 | Rate-limit counters expire within 65 s | Passed |

### 1.4 Error handling (`test_nfr_error_handling.py`)

| ID | Requirement | Status |
| --- | --- | --- |
| NFR-ERR-01 | 10 app-level error cases (400, 404×3, 405, 413, 415, 422, 429, 503) all return exactly `{"error": "..."}` | Passed |
| NFR-ERR-02 | Messages ≤ 160 chars, capitalised, no stack traces, paths or class names | Passed |
| NFR-ERR-03 | 429 and busy 503 carry `Retry-After`; the 429 message repeats the seconds | Passed |
| NFR-ERR-04 | Refused uploads (415/422) leave nothing in temp or storage | Passed |
| NFR-ERR-05 | Missing multipart field also returns `{"error"}` (4 routes) | **Failed** ([NFR-F01](findings.md#nfr-f01-request-validation-errors-break-the-error-contract)) |

### 1.5 Resources, scalability, maintainability (`test_nfr_resources_maintainability.py`)

| ID | Requirement | Measured on E1 | Status |
| --- | --- | --- | --- |
| NFR-RES-01 | API process imports no torch, transformers, librosa or cv2; RSS < 400 MB | none imported; 251 MB | Passed |
| NFR-RES-02 | Heap growth over 60 analyses < 5 MB | +50 KB | Passed |
| NFR-RES-03 | Open file descriptors stable over 100 uploads | 13 → 13 | Passed |
| NFR-RES-04 | Hourly sweep removes stale uploads older than 1 h | 1 removed | Passed |
| NFR-SCAL-01 | 16 concurrent clients × 160 status/poll requests are all answered correctly | 0 unexpected | Passed |
| NFR-SCAL-02 | Queue full gives 503 + `Retry-After: 60` **before** the upload is stored | | Passed |
| NFR-SCAL-03 | Video queue never loads the Swin image model (memory budget) | | Passed |
| NFR-MAINT-01 | Every `app/` module starts with a docstring | 0 missing | Passed |
| NFR-MAINT-02 | No module-level import of heavy ML libraries | 0 offenders | Passed |
| NFR-MAINT-03 | Every `MML_*` in `.env.example` is a real setting | 36/71 documented (NFR-O02) | Passed |
| NFR-MAINT-04 | Misordered verdict bands rejected at start-up | | Passed |

## 2. Automated: Chrome extension (`Browser_Extension/backend/tests/nfr-extension.test.mjs`)

Run: `cd Browser_Extension/backend && node --test tests/nfr-extension.test.mjs` (also included in `npm test`).

| ID | Requirement | Status (E1, Node 22) |
| --- | --- | --- |
| NFR-EXT-SEC-01 | MV3; CSP without `unsafe-eval`, inline or remote scripts; broad host access only optional | Passed |
| NFR-EXT-SEC-02 | Extension pages load only bundled scripts, no inline scripts | Passed |
| NFR-EXT-SEC-03 | Server URL: HTTPS remotely, HTTP only on loopback; no credentials, query or fragment (13 cases) | Passed |
| NFR-EXT-SEC-04 | Requests use `credentials: omit`, `redirect: error`, `no-store`, a timeout, a generic file name, and no empty key header | Passed |
| NFR-EXT-PERF-01 | Oversized image, audio or video is refused locally in < 100 ms with zero network calls | Passed |
| NFR-EXT-PERF-02 | Audio report for a 10-min recording (150 windows) normalised in < 20 ms | Passed |
| NFR-EXT-RES-01 | Video history capped at 250; thumbnails only on the newest 50; oversized thumbnails dropped | Passed |
| NFR-EXT-ERR-01 | Server message shown verbatim (≤ 500 chars); non-JSON, network and timeout errors are plain text | Passed |
| NFR-EXT-REL-01 | A video job exceeding the budget is cancelled on the server (`DELETE /jobs/{id}`) | Passed |
| NFR-EXT-REL-02 | Video budget < 5 min (MV3 service-worker limit) | Passed |

## 3. Live stack (`scripts/nfr_live_check.py` + existing extension e2e test)

| ID | Requirement | E2 (Linux, stub) | E3 (MacBook, real models) |
| --- | --- | --- | --- |
| NFR-LIVE-01 | `/health`, `/ready`, `/models` answer; all 4 model keys loaded | Passed | **Planned** |
| NFR-LIVE-02 | Image response time (p50/p95 over 10 requests) | Passed: p50 39 ms (stub) | **Planned**: target below the 30 s sync timeout, real value to record |
| NFR-LIVE-03 | Audio response time (10 s clip) | Passed: p50 72 ms (stub) | **Planned** |
| NFR-LIVE-04 | Video job completes; polls and stages observed | Passed: done in 1.6 s (stub) | **Planned**: must finish inside the 240 s soft limit |
| NFR-LIVE-05 | 4 concurrent image requests: all 200, no errors | Passed (4/4) | **Planned** |
| NFR-LIVE-06 | 2-min soak at one request per 4 s: no failures, no latency drift | Passed: 30/30, p50 46 → 44 ms | **Planned** (10-min soak suggested) |
| NFR-LIVE-07 | Peak RSS of worker and API within the laptop budget (worker-fast ≤ 2.5 GB) | Measured: worker 115 MB, API 137 MB (stub, no models) | **Planned**: the meaningful measurement |
| NFR-LIVE-08 | Extension provider end-to-end against a live API (`e2e-server.test.mjs`) | Passed 5/5 with a valid PNG (4/5 with the built-in fixture, NFR-F05) | **Planned** |

## 4. Manual: macOS, Chrome extension and web app

The procedures are in [macos-manual-procedures.md](macos-manual-procedures.md). "Tester-reported" means the tester observed it on their MacBook but no screenshot is attached yet.

| ID | Category | Check | Status |
| --- | --- | --- | --- |
| NFR-MAN-01 | Availability | Backend readiness on macOS (`/ready` 200: database, storage, Redis, workers) | Passed (tester-reported) |
| NFR-MAN-02 | Interoperability | Extension connects to the local server and discovers the models | Passed (tester-reported) |
| NFR-MAN-03 | Performance (perceived) | Time from *Analyse* to verdict for an image in the side panel (5 runs) | Planned |
| NFR-MAN-04 | Performance / usability | *Check this page* on an image-heavy page: badges appear, browser stays responsive | Not tested |
| NFR-MAN-05 | Usability / error handling | Stop the API mid-use: the extension shows *Cannot reach … Is it running?*; recovers after restart | Planned |
| NFR-MAN-06 | Reliability | Audio upload (short WAV/MP3) and tab-audio capture in the side panel | Not tested |
| NFR-MAN-07 | Reliability | Video upload in the side panel with the moodylens provider: progress then verdict | Not tested |
| NFR-MAN-08 | Security | API key and server URL are not visible to web pages (DevTools on a page) | Planned |
| NFR-MAN-09 | Compatibility | Extension on Chrome stable (macOS); record the version | Planned |
| NFR-MAN-10 | Compatibility | Extension on another Chromium browser (Edge or Brave) | Planned |
| NFR-MAN-11 | Compatibility | Firefox / Safari | Blocked: the extension uses Chrome-only MV3 APIs (`sidePanel`, `offscreen`, `tabCapture`) |
| NFR-MAN-12 | Compatibility | Web app in Chrome, Safari and Firefox on macOS (upload, result, heatmap) | Planned |
| NFR-MAN-13 | Accessibility | Keyboard-only use of popup and side panel (focus order, visible focus) | Planned |
| NFR-MAN-14 | Accessibility | Lighthouse accessibility score of the web app home and analyser pages | Planned |
| NFR-MAN-15 | Resource use | Activity Monitor: Chrome extension memory while scanning; worker memory with real models | Planned |

Detector accuracy is a quality attribute of the models, not of this code. It is measured with `scripts/benchmark.py`. The tester's first image checks are recorded as **preliminary observations** in the macOS procedures document and are not counted as passed test cases.

## 5. Summary

| Group | Passed | Failed | Blocked | Not tested | Planned |
| --- | --- | --- | --- | --- | --- |
| Backend automated (47 requirements) | 43 | 4 (F01, F02, F03, F04) | 0 | 0 | 0 |
| Extension automated (10) | 10 | 0 | 0 | 0 | 0 |
| Live stack on E2 (8) | 8 | 0 | 0 | 0 | 0 |
| Live stack on E3 (8) | 0 | 0 | 0 | 0 | 8 |
| Manual macOS (15) | 2 (tester-reported) | 0 | 1 | 3 | 9 |

Counting note: pytest reports 52 passed + 7 xfailed because some cases are parametrised (SEC-01 ×5, SEC-06 ×4, PERF-02 ×2, ERR-05 ×4) and REL-11 has an observation test and an assertion test. The table above counts requirements, not pytest items.
