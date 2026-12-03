# Integration Testing

**System:** Mad-Eye Moody Lens (backend, web app, Chrome extension, Telegram bot)
**Build tested:** `main` at `1348254` (after pull request #170)
**Run date:** 3 December 2026
**Environments:** a CPU-only developer laptop (8 GB RAM class; Python 3.12, Node.js 26) for every local run; GitHub Actions Ubuntu and Windows runners for CI.

This report covers **integration testing**: the interfaces between the seven sub-systems of the [System Design Document](../system-design/system-design-document.md#5-subsystem-responsibilities) (User Interfaces, Backend, Media Analysis, Task Management, Forensic Utilities, Database and Storage, Client Integrations), between processes, and between the clients and the backend, from in-process API tests up to a real multi-process stack running the real models, plus a system run with real media. Each sub-system tested on its own is reported in [Unit and Sub-system Testing](../unit-subsystem-testing/README.md).

---

## Contents

1. [Results at a glance](#1-results-at-a-glance)
2. [Integration levels and approach](#2-integration-levels-and-approach)
3. [Contract integration](#3-contract-integration)
4. [Process and stack integration](#4-process-and-stack-integration)
5. [System run with real media](#5-system-run-with-real-media)
6. [Defects found](#6-defects-found)
7. [Observations and limitations](#7-observations-and-limitations)
8. [How to reproduce](#8-how-to-reproduce)
9. [Files in this folder](#9-files-in-this-folder)

---

## 1. Results at a glance

| Level | Suite | Cases | Passed | Failed |
|---|---|---:|---:|---:|
| Contract | Web app ↔ backend (`check_parity`), benchmarks ↔ model cards (`model_cards --check`) | 2 | 2 | 0 |
| Contract, in-process host | Telegram bot client ↔ real backend app (`test_against_host.py`) | 1 | 1 | 0 |
| In-process | Backend HTTP API + Celery (eager) + database + Redis in one process | 201 | 201 | 0 |
| Cross-process, stub models | Live-stack suite (this folder) | 18 | 18 | 0 |
| Cross-process, stub models | Extension service worker ↔ live API | 5 | 5 * | 0 * |
| Cross-process, real models | Live-stack suite (+ face-free video variant) | 19 | 19 | 0 |
| Cross-process, real models | Extension service worker ↔ live API | 5 | 5 * | 0 * |
| System | 45 real-media files through the real-model stack | 45 | 45 † | 0 |
| **Total** | | **296** | **296** | **0** |

\* With a valid image supplied through the test's `MML_E2E_IMAGE` setting. With the test's built-in image, the image case fails on any real server because that image is corrupt (defect **D-1**, section 6).
† "Passed" = the system behaved as specified for that input: a result for valid media, the documented refusal for invalid media. Model accuracy is a separate question (section 7).

**One defect was found** (D-1, in a test fixture of the extension; open).

---

## 2. Integration levels and approach

```mermaid
flowchart TB
    CT["Contract<br/>web app ↔ backend schema, model cards,<br/>bot client ↔ backend app"] --> I1
    I1["In-process<br/>HTTP API + Celery (eager) + SQLite + fake Redis<br/>in one process"] --> I2["Cross-process<br/>real Redis + real Celery worker + real API<br/>over HTTP, stub models"]
    I2 --> I3["Real models<br/>same suites against the stack with the<br/>real detectors loaded"]
    I3 --> S["System<br/>real media of every type through the<br/>real-model stack"]
    C["Clients<br/>web app · extension · bot"] -. live tests .-> I2
    C -. live tests .-> I3
```

```mermaid
flowchart LR
    T["Test client<br/>(pytest / extension<br/>service worker)"] -->|HTTP| A["API process"]
    A -->|enqueue| R[("Redis")]
    R -->|task| W["Celery worker<br/>(models)"]
    W -->|result| D[("Database")]
    W -.->|heartbeat, progress| R
    A -->|read result| D
    A -.->|readiness, events,<br/>cache, revocation| R
```

- **In-process** tests use the backend suite's `client` fixture: the real HTTP API with Celery in eager mode, SQLite and a fake Redis. A backend test counts as integration when it uses the `client` or `workers_up` fixture.
- **Cross-process** tests need the parts as separate processes. `scripts/stub_stack.py` starts a private Redis, one Celery worker on every queue and the API; the suite in [`integration-tests/`](integration-tests/) calls it over HTTP. This is the level that proves the joins in the second diagram as they run in production.
- **Real models:** the same suites were run against a stack with the real detectors (the three main models plus the optional AASIST and SyncNet), Redis, the API and the web app's dev server.

### 2.1 Sub-system interfaces under test

Every interface between sub-systems in the System Design Document's workflow (section 3.1) is covered by at least one test below.

| Interface (System Design Document) | What crosses it | Covered by |
|---|---|---|
| User Interfaces ↔ Backend | API contract; requests through the web app's proxy | CT-1, web app ↔ API check (4.3), browser checks |
| Client Integrations ↔ Backend | the extension's and the bot's API clients | CT-3, E2E-1 … E2E-5 |
| Backend ↔ Task Management | enqueueing, job status, worker heartbeats, live events, batches | IT-02, IT-03, IT-08, IT-09, IT-11; in-process Task Management tests |
| Task Management ↔ Media Analysis | the worker runs the image, audio and video pipelines | IT-05, IT-07, IT-08, IT-11; system run (section 5) |
| Media Analysis ↔ Database and Storage | results, evidence and explanations saved, then read back | IT-05, IT-06, IT-10, IT-16; in-process Media Analysis tests |
| Backend ↔ Database and Storage | result look-ups, the result cache, users and token revocation | IT-06, IT-14, IT-15; in-process Database and Storage tests |
| Backend ↔ Forensic Utilities | the duplicate detector's in-memory comparison (no queue) | IT-12 |
| Media Analysis ↔ model evaluation | benchmark results ↔ model cards ↔ web app | CT-2 |

The browser-only Forensic Utilities (SHA-256, EXIF, file signature, hex viewer) do not call the backend, so they have no interface to integrate; they are covered by the unit and sub-system report and the EQA documents.

---

## 3. Contract integration

| ID | Join | Check | Result |
|---|---|---|---|
| CT-1 | Web app ↔ backend | `python -m scripts.check_parity ../frontend`: models, size limits, frame count, window length, verdict bands and every schema field agree between `schemas.py` and `client.ts` | ✅ agree |
| CT-2 | Benchmarks ↔ model cards ↔ web app | `python -m scripts.model_cards --check`: model cards and `measured.generated.ts` match the committed benchmark results | ✅ up to date |
| CT-3 | Telegram bot ↔ backend | `telegram-bot/tests/test_against_host.py`: the bot's real API client against the real backend app (in process, stub models): image and audio results, readiness, the model list, the bot's report built from the API's audio windows, and a refused file returning the API's own `415` message | ✅ 1/1 |

---

## 4. Process and stack integration

### 4.1 In-process integration (backend)

201 backend tests drive the full HTTP API in one process. All passed.

| Sub-system (System Design Document) | Integration tests | Joins covered (examples) |
|---|---:|---|
| Backend | 95 | upload → validation → task → pipeline → database → response; health, readiness and model list; rate limits and load shedding across API and queue; sign-in, roles and token revocation; receipts signed and verified; traces from request to worker; daily statistics |
| Media Analysis | 32 | evidence and "why this verdict" in results; known-fake matching driving the verdict; heatmaps and audio saliency stored by the worker and served by the API; the second audio model's score in a result; aggregation in a result |
| Task Management | 50 | video jobs, progress and cancellation; live event streams; batches; signed webhooks and their delivery |
| Database and Storage | 24 | identical uploads served from the result cache, and configuration changes invalidating it; retention sweeps and purges; user records and constraints; nothing identifying stored |
| **Total** | **201** | |

User Interfaces, Forensic Utilities and Client Integrations have no in-process backend tests; their integration with the backend is covered by CT-1, CT-3, IT-12 and the client tests in section 4.3.

Per-test results: [`results/backend-in-process-integration.csv`](results/backend-in-process-integration.csv).

### 4.2 Cross-process integration: live-stack suite

[`integration-tests/test_live_stack.py`](integration-tests/test_live_stack.py), run over HTTP against:
- **Stub stack:** `python -m scripts.stub_stack` (private Redis, one Celery worker on all queues, uvicorn API, stub detectors).
- **Real-model stack:** Redis, one worker with the real detectors (plus AASIST and SyncNet), the API and the web app's dev server. The video test used a clip with a visible face (`MML_IT_VIDEO`) and was also run with a face-free clip.

| ID | Joins under test | Check | Stub | Real |
|---|---|---|---|---|
| IT-01 | client ↔ API | `/health` answers | ✅ | ✅ |
| IT-02 | API ↔ Redis ↔ worker | `/ready` is built from the worker's heartbeats in Redis; both queues have a worker; database, storage and Redis OK | ✅ | ✅ |
| IT-03 | API ↔ Redis ↔ worker | `/models` lists the image, face, audio and video detectors as loaded by the worker | ✅ | ✅ |
| IT-04 | API | `/features` contract keys | ✅ | ✅ |
| IT-05 | API → Redis → worker → database → API | Image analysed by the worker, then re-read from the database by id | ✅ | ✅ |
| IT-06 | API ↔ Redis cache ↔ database | Identical bytes return the same analysis with `cached: true` | ✅ | ✅ |
| IT-07 | API → worker (audio) | WAV analysed; duration and per-window segments returned | ✅ | ✅ |
| IT-08 | API → video queue → worker → job store | `202`, then polling until done; progress never goes backwards. Real stack with a face-free clip: refused with "No face was detected…" | ✅ | ✅ ✅ |
| IT-09 | worker → Redis → API (event stream) | `/jobs/{id}/events` streams to a final `done`/`failed` event | ✅ | ✅ |
| IT-10 | API ↔ database (receipt signing) | Receipt issued and verified as valid; an edited receipt is rejected | ✅ | ✅ |
| IT-11 | API → several queues → workers → batch record in Redis | Batch of image + audio + text: two jobs finish, the text file fails alone with its message | ✅ | ✅ |
| IT-12 | API (duplicate detector) | Two identical images + one different: one exact-duplicate group | ✅ | ✅ |
| IT-13 | API validation | Empty image (422), text sent as image (415), text sent as audio (415): only `{"error": ...}`, no traceback | ✅ ×3 | ✅ ×3 |
| IT-14 | API ↔ database / Redis | Unknown analysis, job and batch ids → 404 | ✅ | ✅ |
| IT-15 | API ↔ database ↔ Redis (auth) | Register → log in → `/auth/me` → log out → the same token is refused (revocation list in Redis) | ✅ | ✅ |
| IT-16 | worker evidence + summary → API | Result carries `evidence[]` and `summary[]`; the uploaded file name appears nowhere in it | ✅ | ✅ |

### 4.3 Clients and the live stack

**Extension ↔ live API** (`Browser_Extension/backend/tests/e2e-server.test.mjs`: the extension's real service worker and provider code, with a mocked `chrome.*`):

| ID | Check | Stub | Real |
|---|---|---|---|
| E2E-1 | Server check: `/ready` + `/models` through the extension's "Test connection" | ✅ | ✅ |
| E2E-2 | Image through the service worker (`ANALYZE_IMAGE`, provider "Mad-Eye Moody Lens server") | ✅ with `MML_E2E_IMAGE` · ❌ with the built-in image (D-1) | ✅ with `MML_E2E_IMAGE` |
| E2E-3 | Audio deep analysis: PCM captured → WAV → `/analyze/audio` | ✅ | ✅ |
| E2E-4 | Video job: `202` + polling | ✅ | ✅ |
| E2E-5 | API errors reach the extension as the server's plain-language message | ✅ | ✅ |

**Web app ↔ API:** the web app reaches the API through its dev-server proxy (`GET http://localhost:5173/api/v1/ready` → ready). The browser flows (image, audio and video results, heatmap pickers, evidence lists, receipt download, keyboard use) were checked in Chrome against the real-model stack; see [`docs/eqa-analysis/platform-features-eqa.md`](../eqa-analysis/platform-features-eqa.md) and [`docs/features/verification-guide.md`](../features/verification-guide.md).

**Deployment (CI):** every pull request builds both backend Docker images (compose and Render) and checks that each answers `/api/v1/health` with stub models, and builds the root Dockerfile (`.github/workflows/ci.yml`).

---

## 5. System run with real media

45 files of every supported type, and invalid ones, were sent through the real-model stack. The media are not committed (some are under research-only or copyright terms).

| Category | Files | Outcome |
|---|---:|---|
| Photos with a face (JPG, PNG, WEBP), spliced photo | 4 | Analysed; image and face models scored; heatmaps returned |
| Generated landscapes: plain, with Stable Diffusion settings in a PNG chunk, with a "Midjourney" software tag, with the SDXL invisible watermark, with camera EXIF + GPS | 5 | Analysed; evidence found as designed: metadata **strong** (SD settings), metadata **moderate** (Midjourney tag), watermark **strong** (SDXL), metadata **weak, points to real** (camera EXIF) |
| Invalid images: empty, text renamed `.jpg`, truncated JPEG, over 10 MB, over 40 megapixels | 5 | Refused: 422 empty, 415 unsupported, 422 cannot decode, 413 too large, 422 resolution too large |
| Synthetic speech (operating-system text-to-speech) in WAV, MP3, M4A, FLAC, OGG | 5 | All **likely fake** (overall 0.84–0.91, from the AASIST model); TTS sample-rate evidence on 3 of 5 |
| Real speech (ASVspoof bona fide ×5, a phone voice note), silence | 7 | All **likely real** |
| Spoofed speech (ASVspoof ×5) | 5 | 4 **likely fake**, 1 **uncertain** (0.48) |
| Invalid audio: empty, text renamed `.wav`, 0.3 s clip | 3 | Refused: 422 empty, 415 unsupported, 422 shorter than 0.5 s |
| Videos with a face: talking head (MP4, WEBM, MOV), same face with a different voice dubbed in, portrait clip with and without sound | 6 | Analysed; face model on the sampled frames, soundtrack scored by both speech models when present; lip-sync **match** on the original talking head in all three formats |
| Videos without a detectable face: face too small (640 px wide frame), test pattern | 2 | Job ends with "No face was detected, so the face-manipulation check could not run." |
| Invalid video: empty, text renamed `.mp4`, 300 fps | 3 | Refused: 422 empty, 415 unsupported, 422 frame rate above 240 fps |
| **Total** | **45** | |

---

## 6. Defects found

| ID | Found by | Defect | Proposed fix | Status |
|---|---|---|---|---|
| D-1 | E2E-2 on the stub stack | The extension's live-server image test (`Browser_Extension/backend/tests/e2e-server.test.mjs`) embeds a 16×16 PNG whose image data is truncated and whose checksum is wrong. The API correctly refuses it as undecodable, so the test fails on every real server unless a valid image is passed in `MML_E2E_IMAGE`, which hides whether the extension's image path works. | Replace the embedded base64 image with a valid PNG. Checked locally: with a valid PNG embedded, E2E-2 passes against both stacks. | Open (the fix is outside `docs/`; for the extension's owner) |

Defects found by earlier testing of the same features (CORS for cross-origin sign-in, a batch rate-limit bypass, the empty face-heatmap panel on audio results, three Windows-only failures in the benchmark tools, duplicate list keys in the "why this verdict" list) were fixed in pull request #170 before this run and are covered by the tests above.

---

## 7. Observations and limitations

These are behaviours worth knowing, not failures of the tests.

1. **Evidence does not change the headline verdict by default.** Files with the SDXL watermark or Stable Diffusion settings got **strong** evidence of AI generation but a **likely real** verdict, because the image model scored them low. This is the designed default (`MML_EVIDENCE_POLICY`); the evidence is shown under "Why this verdict". `MML_EVIDENCE_POLICY=provenance_override` lets strong provenance evidence set the verdict.
2. **The main speech model misses synthetic speech that the second model catches.** wav2vec2 scored every text-to-speech clip 0.00; AASIST scored them 0.84–0.91. With AASIST off, those clips would be "likely real" (see [`docs/benchmarks/2026-12-03-audio/report.md`](../benchmarks/2026-12-03-audio/report.md)).
3. **False alarms on real media.** A heavily graded film still and a low-resolution real talking-head clip were rated likely fake by the image and face models. Accuracy on real-world media needs the benchmark (`python -m bench`) with labelled image and face datasets.
4. **A video without a detectable face fails as a whole**, even when its soundtrack could be analysed. Small faces fall below the face detector's minimum size.
5. **The lip-sync check gave no signal on the dubbed clip** (a different voice over the same face); it reported a match only on the original talking head.
6. **The bot and the backend allow different Pillow versions:** the bot pins `pillow<12`, while the backend installs the newest Pillow (13 at the time of testing). They need separate virtual environments; installing the bot's requirements into the backend's environment downgrades Pillow. CT-3 needs both packages, so run it in a separate environment that has the backend's requirements plus `python-telegram-bot`.
7. **API and worker must share settings.** The result cache key is computed in the API process; when an optional model was switched on for the worker only, the API kept serving the earlier cached result. With the same settings on both (as Docker Compose does with one `.env`), results were correct.
8. **Rate limits apply to test traffic.** On a stack with rate limits on, the live-stack suite waits out `429` responses using `Retry-After`; this lengthens the run but does not change results.

---

## 8. How to reproduce

Commands are the same on Windows, macOS and Linux unless shown otherwise. Set up the backend and frontend first ([`functional-ui-models-backend/README.md`](../../functional-ui-models-backend/README.md)).

**Contract and in-process integration** (from `functional-ui-models-backend/backend`):

```bash
python -m scripts.check_parity ../frontend
python -m scripts.model_cards --check
pytest -q                     # the 201 in-process integration tests run with the unit tests
```

**Bot ↔ backend contract** (from `telegram-bot/`, in an environment with the backend's requirements plus `python-telegram-bot`):

```bash
pytest tests/test_against_host.py
```

**Cross-process, stub stack:**

```bash
cd functional-ui-models-backend/backend
python -m scripts.stub_stack --port 8100      # terminal 1; wait for "READY http://127.0.0.1:8100"
```

Terminal 2, macOS / Linux:

```bash
MML_IT_URL=http://127.0.0.1:8100 pytest -v ../../docs/integration-testing/integration-tests

cd ../../Browser_Extension/backend
MML_E2E_URL=http://127.0.0.1:8100 MML_E2E_IMAGE=<any valid PNG or JPEG> MML_E2E_VIDEO=<any short MP4> \
  node --test tests/e2e-server.test.mjs
```

Terminal 2, Windows PowerShell:

```powershell
$env:MML_IT_URL="http://127.0.0.1:8100"; pytest -v ..\..\docs\integration-testing\integration-tests

cd ..\..\Browser_Extension\backend
$env:MML_E2E_URL="http://127.0.0.1:8100"; $env:MML_E2E_IMAGE="<any valid PNG or JPEG>"; $env:MML_E2E_VIDEO="<any short MP4>"
node --test tests/e2e-server.test.mjs
```

**Cross-process, real models:** start the full stack (Docker, or the four processes in the backend README), wait for `/api/v1/ready`, then run the same commands with `MML_IT_URL` / `MML_E2E_URL` set to its address (`http://127.0.0.1:8000`, or `:8080` with Docker) and `MML_IT_VIDEO` / `MML_E2E_VIDEO` set to a short clip with a visible face.

---

## 9. Files in this folder

| File | Contents |
|---|---|
| `README.md` | This report |
| `integration-tests/test_live_stack.py` | The cross-process suite (IT-01 … IT-16); skipped unless `MML_IT_URL` is set |
| `results/backend-in-process-integration.csv` | The 201 backend in-process integration tests: sub-system, test id, outcome, duration |
| `results/integration-cross-process.csv` | Every cross-process and contract case on the stub and real-model stacks, with notes |
