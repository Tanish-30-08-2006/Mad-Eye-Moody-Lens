# Mad-Eye Moody Lens: backend, web app and local stack

This folder holds the working system of Mad-Eye Moody Lens: the FastAPI backend, the Celery inference workers, the React web app, and the files to run them locally or with Docker. It estimates how likely it is that an image, a voice clip or a video is AI-generated or manipulated.

For the project overview, the full feature list and the other clients (Chrome extension, Telegram bot), start with the [repository README](../README.md). This file explains how the backend is built and how to run and develop it on **Windows, macOS or Linux**.

## Contents

1. [Folder layout](#1-folder-layout)
2. [Architecture](#2-architecture)
3. [Multi-model analysis](#3-multi-model-analysis)
4. [Backend code structure](#4-backend-code-structure)
5. [API at a glance](#5-api-at-a-glance)
6. [Run with Docker (any OS)](#6-run-with-docker-any-os)
7. [Run without Docker](#7-run-without-docker)
8. [Configuration](#8-configuration)
9. [Develop and test](#9-develop-and-test)
10. [Licences](#10-licences)

---

## 1. Folder layout

```text
functional-ui-models-backend/
├── backend/                  FastAPI API + Celery workers (one Python codebase, several roles)
│   ├── app/                  application code (see section 4)
│   ├── migrations/           Alembic database migrations
│   ├── scripts/              model download, contract check, ONNX export, model cards, stub stack
│   ├── bench/                offline accuracy / robustness benchmark harness
│   ├── load/                 Locust load test
│   ├── tests/                pytest suite (stub models, in-memory database, fake Redis)
│   ├── Dockerfile            image for docker-compose.prod.yml
│   └── Dockerfile.render     image for a hosted (Render) deployment
├── frontend/                 React + TypeScript + Vite web app (nginx config for Docker)
├── observability/            Prometheus config and alert rules (optional)
├── docker-compose.prod.yml   full stack: proxy, API, workers, scheduler, PostgreSQL, Redis
├── .env.example              every runtime setting, with its default
└── dev.sh                    local launcher for macOS / Linux (bash)
```

---

## 2. Architecture

The API process **never loads a model**. It validates uploads, stores them temporarily and puts a task on a Redis queue. Celery workers load the models once and run every analysis. This keeps the API small and responsive while the CPU-heavy work happens elsewhere.

```mermaid
flowchart LR
    subgraph Clients
        Web["Web app (React)"]
        Ext["Chrome extension"]
        Bot["Telegram bot"]
    end

    subgraph Edge["Ingress"]
        Proxy["nginx<br/>serves the web app,<br/>proxies /api"]
    end

    subgraph API["API (no models)"]
        Fast["FastAPI<br/>validation · rate limits ·<br/>auth · results"]
    end

    subgraph Queue["Redis"]
        QF["inference.fast<br/>(image, audio)"]
        QV["inference.video<br/>+ maintenance"]
        HB["worker heartbeats ·<br/>rate-limit counters ·<br/>result cache"]
    end

    subgraph Workers["Celery workers (models loaded once)"]
        WF["worker-fast<br/>image + face + audio models"]
        WV["worker-video<br/>face + audio models"]
        Beat["beat<br/>hourly clean-up"]
    end

    subgraph Store["Storage"]
        DB[("PostgreSQL / SQLite<br/>results, jobs, users")]
        Files[("Upload storage<br/>local folder or S3")]
    end

    Ext --> Fast
    Bot --> Fast
    Web --> Proxy --> Fast
    Fast --> QF & QV
    Fast --> DB & Files
    Fast -. reads .-> HB
    QF --> WF
    QV --> WV
    Beat --> QV
    WF & WV --> DB & Files
    WF & WV -. heartbeat .-> HB
```

**How a request flows**

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant R as Redis
    participant W as Worker
    participant D as Database

    B->>A: POST /api/v1/analyze/image (file)
    A->>A: size cap (413) → file type by magic bytes (415) → deep check (422)
    A->>R: cache lookup (same bytes + same models?)
    A->>R: enqueue task on inference.fast
    R->>W: task
    W->>W: models + evidence checks + explanations
    W->>D: save result (kept 7 days)
    W-->>A: result
    A-->>B: 200 verdict, scores, evidence, "why this verdict"

    B->>A: POST /api/v1/analyze/video
    A->>R: enqueue on inference.video
    A-->>B: 202 job id
    loop until done
        B->>A: GET /api/v1/jobs/{id} (or the /events stream)
        A-->>B: progress
    end
```

- **Images and audio** are synchronous: the API waits up to 30 s for the worker, then replies.
- **Videos** are asynchronous: the API replies `202` with a job id, and the client polls `GET /jobs/{id}` or listens to `GET /jobs/{id}/events`.
- **Readiness** (`/ready`, `/models`) comes from worker heartbeats in Redis, because the API has no models of its own.
- **Privacy:** uploads are deleted when their task ends; results and heatmaps are kept for 7 days. File names, IPs and media bytes are never stored or logged. Rate limits key on an HMAC of the client, not its IP.

---

## 3. Multi-model analysis

Each media type can be analysed by more than one model. In the web app's analyser, every tab (Image, Audio, Video) has a **detection model** selector and a **Manage models** button.

```mermaid
flowchart TD
    U["User picks a file and a model<br/>(per tab: Image · Audio · Video)"] --> C{Which model?}
    C -->|Built-in / local| L["This backend<br/>(models on your own server)"]
    C -->|ZeroTrue cloud, audio| Z["This backend forwards the file<br/>with the user's key to ZeroTrue"]
    C -->|Registered external model| X["The browser calls the provider<br/>directly with the user's key"]
    L --> R1["Full result: verdict, per-model scores,<br/>evidence, explanations, receipt"]
    Z --> R2["Provider verdict and score"]
    X --> R3["Provider verdict and score<br/>(video: whole file or extracted frames)"]
```

| Tab | Built-in (local, no key needed) | With an API key |
|---|---|---|
| **Image** | Built-in pipeline: `Organika/sdxl-detector` (Swin Transformer, whole image) + `Xicor9/efficientnet-b0-ffpp-c23` (EfficientNet-B0, each face, with Grad-CAM) | Any registered external image model |
| **Audio** | Local model: `MelodyMachine/Deepfake-audio-detection-V2` (wav2vec2, 4 s windows). Optional second local model: AASIST (`MML_AASIST_ENABLED=true`) | ZeroTrue cloud API, or any registered external audio model |
| **Video** | Built-in pipeline: 24 sampled frames scored by the face model + the soundtrack scored by the audio model. Optional lip-sync check: SyncNet (`MML_SYNCNET_ENABLED=true`) | Any registered external video model: **direct video upload** or **extracted frames** (frames decoded in the browser, verdicts combined) |

**Local models** run on your own server, so media never leaves it. On top of the model scores, the built-in pipelines add independent evidence (Content Credentials, invisible watermarks, metadata, compression and noise analysis, face tracks over time) and explanations (heatmaps for images and video, a saliency grid for audio). When a media type has more than one local model, the overall score is combined with `MML_AGGREGATION` (`max` by default, or `weighted` / `mean_logit`).

**External models with an API key** (added under **Manage models**):
- Each profile stores a name, provider, media type, endpoint, model id and authentication type (`none`, `bearer` or a custom `header`). Profiles can be switched on or off, tested with a sample request, and one can be made active per tab.
- Calls go **directly from the browser** to the provider. The key stays in browser storage (this session by default, optionally kept) and is never sent to this backend. If the provider does not allow browser requests (CORS), the app says so instead of routing the key through the server.
- **ZeroTrue** (audio) is the one exception: the key is sent with that single request to this backend's `/analyze/audio/zerotrue`, which forwards the validated file to ZeroTrue and does not store the key.
- External results are kept in the browser's history next to built-in results, without keys or media.

The **audio workbench** in the web app adds a waveform and spectrogram view of the user's own file, computed in the browser, and lets the user re-scan a selected stretch of audio with the chosen model.

---

## 4. Backend code structure

```text
backend/app/
├── main.py            app factory: middleware (request id, metrics, security headers, CORS), error format
├── schemas.py         the API contract (Pydantic); mirrored in frontend/src/api/client.ts
├── api/
│   ├── routes.py      /api/v1 analysis, jobs, results, explanations, receipts, batch, links, health
│   └── auth_routes.py /api/v1/auth: sign-in (Google OAuth or demo accounts), JWT refresh, roles
├── core/              settings (MML_* variables), upload validation, rate limits, storage, Redis,
│                      safe link fetching, logging, metrics, tracing, auth helpers
├── db/                SQLAlchemy models and sessions (Alembic migrations in ../migrations)
├── detectors/         one class per model behind a common interface; registry built once per worker;
│                      stub detectors for tests; optional ONNX Runtime versions
├── forensics/         evidence extractors: C2PA, watermarks, metadata, container, ELA, JPEG history,
│                      noise, spectrum, face tracks, lip-sync, pulse signal, known-fake matching
├── explain/           Grad-CAM / Grad-CAM++ / Eigen-CAM (face and whole-image models), audio occlusion,
│                      faithfulness check
├── preprocessing/     face detection and crops, ffmpeg / ffprobe helpers with resource limits
├── services/          pipelines per media type, verdict and score aggregation, jobs, batches, result
│                      cache, receipts, webhooks, "why this verdict" text, monitoring, duplicate detector
└── worker/            Celery app (queues, model loading at start-up) and tasks
```

**Rules the code follows**
- The API process never imports PyTorch, transformers, librosa or OpenCV at module level. Only workers load them.
- Uploads are checked in a fixed order: size cap (`413`) → real file type from its first bytes, never the name or browser type (`415`) → deep check with Pillow / ffprobe (`422`).
- Models load with `trust_remote_code=False`, from revisions and SHA-256 checksums pinned in `.env` (`download_models` prints them), and every label map is checked at load: a model whose labels can't be mapped stays unloaded instead of giving inverted answers. Workers run offline once the weights are cached.
- Expected errors return `{"error": "<plain-language message>"}`, which the web app shows as is.
- New fields and endpoints are additive under `/api/v1`. `python -m scripts.check_parity ../frontend` fails if the backend and the web app disagree on the contract.

---

## 5. API at a glance

All paths are under `/api/v1`. Interactive documentation is at `/docs` when the API runs in development mode.

| Area | Endpoints |
|---|---|
| Health | `GET /health` · `GET /ready` · `GET /models` · `GET /features` · `GET /metrics` |
| Analyse | `POST /analyze/image` · `POST /analyze/audio` · `POST /analyze/video` (202) · `POST /analyze/audio/zerotrue` |
| Many files / links | `POST /analyze/batch` · `GET /batches/{id}` · `POST /analyze/url` (off unless `MML_URL_FETCH_ENABLED`) |
| Jobs | `GET /jobs/{id}` · `GET /jobs/{id}/events` (live progress) · `DELETE /jobs/{id}` |
| Results | `GET /analyses/{id}` · `/explanation` · `/audio-explanation` · `/forensics` · `/receipt` · `POST /receipts/verify` |
| Webhooks | `GET /webhooks/secret` (needs an API key; off unless `MML_WEBHOOKS_ENABLED`) |
| Tools | `POST /duplicate-detection/compare` |
| Accounts | `/auth/login` · `/auth/register` · `/auth/refresh` · `/auth/logout` · `/auth/me` · `/auth/oauth/*` |

---

## 6. Run with Docker (any OS)

Works the same on Windows, macOS and Linux with Docker Desktop (or Docker Engine). Give Docker at least **6 GB of memory**; images and model weights need about **8 GB of disk**. Everything runs on the CPU.

```bash
cd functional-ui-models-backend
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
# Edit .env: set POSTGRES_PASSWORD (also inside MML_DATABASE_URL) and MML_CLIENT_HASH_SECRET

# 1. Download the models once (needs internet); paste the printed pins into .env
docker compose -f docker-compose.prod.yml run --rm -e HF_HUB_OFFLINE=0 -e TRANSFORMERS_OFFLINE=0 worker-fast python -m scripts.download_models

# 2. Start the stack
docker compose -f docker-compose.prod.yml up -d

# 3. When the workers have loaded their models, this returns "ready"
curl http://localhost:8080/api/v1/ready
```

Then open **http://localhost:8080** in a browser.

| Service | Role |
|---|---|
| `proxy` | nginx: serves the web app, forwards `/api` (port 8080) |
| `api` | FastAPI (Gunicorn + Uvicorn), no models |
| `migrate` | applies database migrations, then exits |
| `worker-fast` | image and audio queue (image, face and audio models) |
| `worker-video` | video and clean-up queues (face and audio models) |
| `beat` | schedules the hourly clean-up |
| `postgres`, `redis` | database and queue |
| `telegram-bot` | optional: `--profile telegram` |
| `jaeger`, `prometheus` | optional tracing and metrics: `--profile observability` |

### SSL Anti-Spoofing for audio uploads

Run the export once from this directory with the Python environment that can
run the [upstream SSL Anti-Spoofing project](https://github.com/TakHemlata/SSL_Anti-spoofing).
Pass its checkout (which contains `model.py` and `xlsr2_300m.pt`) and the
trusted `Best_LA_model_for_DF.pth` checkpoint:

```text
python backend/scripts/export_ssl_audio.py <upstream-checkout> <checkpoint> data/ssl-audio/ssl-aasist.pt
```

Set `MML_SSL_AUDIO_ENABLED=true` in `.env` and start Compose with
`docker compose -f docker-compose.prod.yml --profile ssl-audio up -d --build`.
Create `data/ssl-audio` before starting the profile and put the exported archive there.
The worker runs as UID 10001: the directory must be traversable and the model readable
by that user (for example, `chmod 755 data/ssl-audio` and `chmod 644 data/ssl-audio/ssl-aasist.pt` on Linux).
The extra worker mounts the directory read-only and has a 3 GiB limit, in addition to
the other services (fast worker 2.5 GiB, video worker 1.75 GiB, API 0.5 GiB,
plus infrastructure). Budget for their combined limits and the host. Starting the
profile while disabled starts an idle worker; the API keeps SSL unavailable.
Optional `MML_SSL_AUDIO_SHA256` verifies the exported archive before loading.
Once it loads, open **Audio** and choose **SSL Anti-Spoofing (local)** in the model picker.
Short clips use the same upload, results, and history flow as the existing audio detector.
SSL uses synchronous inference and accepts at most `MML_SSL_AUDIO_MAX_SECONDS`
(default 8 seconds) and 25 MB. Longer or unreadable durations are rejected before
dispatch. The actual limit is shown in the model picker and returned in `/models`.
Increase the limit only after measuring the target CPU and timeouts; even short clips
can time out under load. The local `solo` worker has no enforced Celery time limits,
so a hung task may require an operator restart. Scores use duration-weighted windows;
a trailing segment under 0.5 seconds is discarded. Review the upstream model, XLS-R
and checkpoint licences and terms before use; audio quality, channel conditions and
unseen synthesis methods may affect results.


- **No model download:** set `MML_DETECTOR_BACKEND=stub` in `.env`. Fixed scores flow through every screen, which is enough for UI work and demos of the flow.
- **Optional models:** run `python -m scripts.download_models --aasist --syncnet` the same way, then set `MML_AASIST_ENABLED=true` and/or `MML_SYNCNET_ENABLED=true`. The API and the workers read the same `.env`, which matters: the result cache is keyed on these settings.

---

## 7. Run without Docker

Four processes: Redis, one Celery worker, the API and the web app. One worker serves every queue, so the models load once (about 2.5 GB of RAM).

### Prerequisites

| | Windows | macOS | Linux (Debian/Ubuntu) |
|---|---|---|---|
| Python 3.11 or 3.12 | `winget install Python.Python.3.12` | `brew install python@3.12` | `sudo apt install python3.12 python3.12-venv` |
| Node.js 20+ | `winget install OpenJS.NodeJS.LTS` | `brew install node` | from nodejs.org or your package manager |
| FFmpeg (ffmpeg + ffprobe on `PATH`) | `winget install Gyan.FFmpeg` | `brew install ffmpeg` | `sudo apt install ffmpeg` |
| Redis 7 | `docker run -d -p 6379:6379 redis:7`, or Redis in WSL | `brew install redis` | `sudo apt install redis-server` |

### Set up once

macOS / Linux (bash):

```bash
cd functional-ui-models-backend/backend
python3 -m venv .venv
source .venv/bin/activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt -r requirements-dev.txt
pip install --no-deps -r requirements-evidence.txt   # optional evidence checks (C2PA, watermarks, ...)
cp .env.dev.example .env                             # SQLite file + local upload folder, no Postgres needed
alembic upgrade head
cd ../frontend && npm install
```

Windows (PowerShell):

```powershell
cd functional-ui-models-backend\backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt -r requirements-dev.txt
pip install --no-deps -r requirements-evidence.txt   # optional; pdqhash needs the C++ build tools
Copy-Item .env.dev.example .env
alembic upgrade head
cd ..\frontend; npm install
```

On macOS and Linux, `./dev.sh setup` does all of the above in one step (run `bash dev.sh setup` if it is not executable).

### Start (one terminal each, from `backend/` with the virtual environment active)

| # | Process | Command | `dev.sh` shortcut |
|---|---|---|---|
| 1 | Redis | `redis-server` (or the Docker container above) | `./dev.sh redis` |
| 2 | Worker | `celery -A app.worker.celery_app worker -Q inference.fast,inference.video,maintenance --pool=solo --loglevel=INFO` | `./dev.sh worker` |
| 3 | API | `uvicorn app.main:app --reload --reload-dir app --port 8000` | `./dev.sh api` |
| 4 | Web app | `npm run dev` (in `frontend/`) | `./dev.sh web` |

Open **http://localhost:5173**. The page shows how many detectors are loaded; the first worker start downloads the models. The API docs are at http://localhost:8000/docs.

- `--pool=solo` runs one process without `fork()`: it is required on Windows and avoids fork-safety crashes on macOS.
- The web app's dev server forwards `/api` to port 8000, so no CORS setup is needed locally.
- If a model download fails with `CERTIFICATE_VERIFY_FAILED`, point Python at certifi's certificates: `SSL_CERT_FILE` = the path printed by `python -c "import certifi; print(certifi.where())"`.
- Set `MML_DETECTOR_BACKEND=stub` in `backend/.env` to skip the models entirely.

---

## 8. Configuration

All settings are environment variables starting with `MML_`, read from `.env` (Docker) or `backend/.env` (local). Every one is listed with its default in [`.env.example`](.env.example). The ones you are most likely to change:

| Variable | Default | Purpose |
|---|---|---|
| `MML_DETECTOR_BACKEND` | `real` | `stub` = fixed scores, no model download |
| `MML_DATABASE_URL`, `MML_REDIS_URL` | PostgreSQL / Redis in compose | database and queue |
| `MML_STORAGE_BACKEND` | `local` | `local` folder or `s3` (MinIO / S3) for uploads |
| `MML_BAND_LOW`, `MML_BAND_HIGH` | `0.35`, `0.65` | verdict bands: likely real ≤ low, likely fake ≥ high, otherwise uncertain |
| `MML_AGGREGATION` | `max` | how per-model scores become the overall score |
| `MML_AASIST_ENABLED`, `MML_SYNCNET_ENABLED` | `false` | optional second audio model and lip-sync check |
| `MML_API_KEYS` | `[]` | keys for higher rate limits, webhooks and the bot |
| `MML_URL_FETCH_ENABLED`, `MML_WEBHOOKS_ENABLED` | `false` | link analysis and job-completion webhooks |
| `MML_CORS_ORIGINS`, `MML_CORS_ORIGIN_REGEX` | — | only for clients on another origin (extensions, a separately hosted frontend) |
| `MML_JWT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | — | sign-in and roles |

Keep the API and the workers on the **same** settings: both read them, and the result cache depends on them.

Hosted deployment (Render for the API, Vercel for the web app) is described in [`docs/deployment/`](../docs/deployment/).

---

## 9. Develop and test

Backend (from `backend/`):

```bash
ruff check app tests scripts bench load
mypy app
python -m scripts.check_parity ../frontend    # backend and web app agree on the API contract
pytest -q                                     # stub models, in-memory SQLite, fake Redis
```

Frontend (from `frontend/`):

```bash
npm ci
npm test            # unit tests
npm run build       # type check + production build
```

More testing tools:
- **Benchmarks:** `python -m bench --target image|face|audio --adapter folder --data <dataset with real/ and fake/>` writes AUC, EER, latency and memory reports; `python -m scripts.model_cards` turns them into the model cards in `docs/model-cards/`.
- **Load test:** start `python -m scripts.stub_stack --rate-limits`, then run Locust with `load/locustfile.py` (see its docstring).
- **Whole stack without models:** `python -m scripts.stub_stack` starts Redis, a worker and the API with stub models in a temporary folder.
- CI (`.github/workflows/ci.yml`) runs the lint, type, contract and test commands above on every pull request, plus a Windows test job and builds of the Docker images.

The design documents for each feature, the verification guide and the security notes are in [`docs/features/`](../docs/features/) and [`docs/security/`](../docs/security/).

---

## 10. Licences

The image detector (`Organika/sdxl-detector`) is CC BY-NC 3.0 and the face model is published for research and education. The audio model is Apache-2.0; the optional AASIST and SyncNet weights are MIT. This is non-commercial coursework and must not be offered as a commercial service.

The `reference-models/` folder at the repository root holds weights from earlier experiments. They are kept for reference only and are not loaded by this system.
