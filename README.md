# Mad-Eye Moody Lens

**Multi-Modal Media Verification & Deepfake Detection Engine**

[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PyTorch](https://img.shields.io/badge/PyTorch-2.0+-EE4C2C.svg?logo=pytorch&logoColor=white)](https://pytorch.org)
[![Celery](https://img.shields.io/badge/Celery-5.4+-37814A.svg?logo=celery&logoColor=white)](https://docs.celeryq.dev)
[![React](https://img.shields.io/badge/React-18.0+-61DAFB.svg?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5+-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Manifest V3](https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-4285F4.svg?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](#12-license)

Mad-Eye Moody Lens is an automated digital forensics tool for detecting deepfakes and AI-generated media. It screens images, audio tracks, and video clips for facial manipulation, speech synthesis, and synthetic generation artifacts. Designed to run on standard multi-core CPUs without requiring dedicated GPU infrastructure, it offloads heavy neural network inference to background Celery workers and processes privacy-sensitive forensic utilities entirely inside the client browser.

---

## Table of Contents

- [1. Overview](#1-overview)
- [2. Features](#2-features)
- [3. System Architecture](#3-system-architecture)
- [4. Technology Stack](#4-technology-stack)
- [5. Getting Started](#5-getting-started)
- [6. Environment Configuration](#6-environment-configuration)
- [7. Running with Docker](#7-running-with-docker)
- [8. Testing](#8-testing)
- [9. Security and Privacy](#9-security-and-privacy)
- [10. Known Limitations](#10-known-limitations)
- [11. Contributing](#11-contributing)
- [12. License](#12-license)
- [13. Documentation](#13-documentation)

---

## 1. Overview

Online platforms face an increasing volume of synthetic images, cloned voices, and manipulated videos. Mad-Eye Moody Lens addresses this challenge with a modular analysis pipeline that balances detection depth with operational practicality.

The system uses pre-trained foundation models rather than custom-trained classifiers:
- **Image analysis** combines a Swin Transformer (`Organika/sdxl-detector`) for global diffusion footprints with an EfficientNet-B0 CNN (`Xicor9/efficientnet-b0-ffpp-c23`) for facial manipulation, generating Grad-CAM heatmaps to highlight suspicious facial regions.
- **Audio analysis** inspects 16 kHz speech recordings with Wav2Vec2 (`MelodyMachine/Deepfake-audio-detection-V2`) using sliding acoustic windows.
- **Video analysis** samples 24 frames across the duration, scoring faces and the soundtrack asynchronously.

### Access Model
The platform supports two access paths:
1. **Public Forensic Triage:** Unauthenticated users can submit media directly for immediate analysis without creating accounts or supplying credentials.
2. **Authenticated Operations:** When configured, Google OAuth 2.0 with signed JSON Web Tokens (JWT) and Role-Based Access Control (RBAC) manages authenticated roles (`analyst`, `admin`) for administrative actions and audit logging.

---

## 2. Features

| Feature | Target Media | Processing Model | Scope & Output |
| :--- | :--- | :--- | :--- |
| **Image Deepfake Detection** | JPEG, PNG, WebP (up to 10 MB) | Synchronous HTTP | Swin Transformer + face crops with Grad-CAM visual heatmaps. |
| **Video Deepfake Detection** | MP4, WebM, MOV (up to 100 MB) | Asynchronous Task | 24 sampled frames, facial scoring, soundtrack evaluation, polling API. |
| **Audio Deepfake Detection** | WAV, MP3, AAC, FLAC (up to 25 MB) | Synchronous HTTP | 4.0-second sliding windows with Wav2Vec2 spectral scoring. |
| **Duplicate Image Detection** | Image pairs or batches (up to 20) | Sync & Async | 64-bit DCT perceptual hashing (pHash) and SHA-256 with PDF export. |
| **SHA-256 Integrity Suite** | Any file format | Client-Side (Browser) | Web Crypto API hashing, side-by-side comparison, JSON manifest export. |
| **EXIF Metadata Viewer** | JPEG, TIFF | Client-Side (Browser) | Parses camera tags, exposure settings, GPS coordinates, and JSON export. |
| **Chrome Extension (MV3)** | Webpage images, audio & videos | Client-Side & Background | Multi-provider/multi-model selector (BitMind, ZeroTrue, Moody Lens, Custom REST profiles) across Image, Audio, and Video. |
| **Multi-Model External API Registry** | Image, Audio & Video | Direct Client Dispatch | Per-modality external model profiles with direct-video or extracted-frame video analysis, connection testing, and history preservation. |
| **Telegram Forensics Bot** | Photos, audio clips, videos | Client / Webhook | Thin client forwarding media to backend endpoints with Markdown summaries. |

---

## 3. System Architecture

The architecture separates user-facing HTTP handling from resource-intensive machine learning workloads:

```mermaid
flowchart TD
    subgraph Clients["Clients"]
        Web["React 18 Frontend"]
        Ext["Chrome Extension (MV3)"]
        Bot["Telegram Bot"]
    end

    subgraph Gateway["Ingress & API Gateway"]
        Proxy["Nginx Reverse Proxy (:8080)"]
        API["FastAPI Backend (:8000)"]
    end

    subgraph Broker["Task Broker & State"]
        Redis[("Redis 7")]
    end

    subgraph Workers["Inference Workers"]
        FastWorker["worker-fast (Image & Audio)"]
        VideoWorker["worker-video (Video Pipeline)"]
        Beat["celery-beat (Hourly Cleanup)"]
    end

    subgraph Storage["Persistence & Ephemeral Storage"]
        DB[("PostgreSQL / SQLite")]
        Disk[("Temporary Upload Storage")]
    end

    Web --> Proxy
    Proxy --> API
    Ext --> API
    Bot --> API

    API --> Disk
    API --> Redis
    API --> DB

    FastWorker --> Redis
    FastWorker --> Disk
    FastWorker --> DB

    VideoWorker --> Redis
    VideoWorker --> Disk
    VideoWorker --> DB

    Beat --> Redis
```

1. **Client Tier:** React 18 single-page application, Chrome extension, and Telegram bot.
2. **Ingress Gateway:** Nginx terminates external traffic on port 8080, serving static web assets and proxying `/api/` calls to FastAPI on port 8000.
3. **Queue & Broker:** Redis 7 manages task queues (`inference.fast`, `inference.video`, `maintenance`), task heartbeats, and rate-limiting counters.
4. **Worker Pool:** Celery workers run PyTorch inference under strict thread limits (`MML_TORCH_THREADS=4`) to prevent CPU starvation.
5. **Storage Layer:** PostgreSQL (or local SQLite) stores job records and analysis scores. Ephemeral uploads reside on disk until processing finishes.

---

## 4. Technology Stack

| Component | Technologies | Role |
| :--- | :--- | :--- |
| **Backend API** | FastAPI, Uvicorn, Pydantic v2 | Asynchronous REST routing, input validation, request tracing |
| **Machine Learning** | PyTorch (CPU), Torchvision, Hugging Face Transformers | Swin Transformer, EfficientNet-B0, and Wav2Vec2 inference |
| **Vision & Audio** | OpenCV (headless), Pillow, Librosa, SoundFile, FFmpeg | Haar cascade face detection, Grad-CAM, audio resampling |
| **Task Queue** | Celery 5.4, Redis 7 | Distributed job execution, worker scheduling, live progress |
| **Persistence** | PostgreSQL 16 / SQLite, SQLAlchemy, Alembic | Relational storage for analysis results and migration tracking |
| **Frontend UI** | React 18, TypeScript, Vite, TailwindCSS | Single-page application, interactive views, heatmap overlays |
| **Client Forensics** | Web Crypto API, jsPDF, ArrayBuffer parsing | Browser-local SHA-256 calculation and EXIF tag extraction |
| **Client Integrations** | Chrome Manifest V3, python-telegram-bot | Browser extension and Telegram chat interfaces |

---

## 5. Getting Started

### Prerequisites

- **Python:** 3.10, 3.11, or 3.12 (Python 3.12 recommended for widest ML wheel availability).
- **Node.js:** 18.x or 20.x with npm.
- **Redis:** Redis 7.0+ running locally (`redis-server`).
- **FFmpeg:** `ffmpeg` and `ffprobe` installed and present on system `PATH`.

---

### Step 1: Clone and Set Up Virtual Environment

```bash
git clone https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens.git
cd Mad-Eye-Moody-Lens/functional-ui-models-backend

# Create and activate a Python virtual environment
python -m venv backend/.venv
# Windows:
.\backend\.venv\Scripts\Activate.ps1
# macOS / Linux:
source backend/.venv/bin/activate
```

---

### Step 2: Install Dependencies

```bash
# Install PyTorch CPU wheels first
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu

# Install backend dependencies
pip install -r backend/requirements.txt
pip install -r backend/requirements-dev.txt

# Install frontend dependencies
cd frontend
npm install
cd ..
```

---

### Step 3: Configure Environment & Run Migrations

```bash
# Initialize development settings
cp backend/.env.dev.example backend/.env

# Apply database migrations
cd backend
alembic upgrade head
cd ..
```

---

### Step 4: Run Development Services

Start each service in a dedicated terminal window:

```bash
# Terminal 1: Redis Broker
redis-server

# Terminal 2: Celery Worker
cd functional-ui-models-backend/backend
celery -A app.worker.celery_app worker -Q inference.fast,inference.video,maintenance --pool=solo --loglevel=INFO

# Terminal 3: FastAPI Web Server (Port 8000)
cd functional-ui-models-backend/backend
uvicorn app.main:app --reload --reload-dir app --port 8000

# Terminal 4: React Frontend (Port 5173)
cd functional-ui-models-backend/frontend
npm run dev
```

*Note for macOS/Linux developers:* The repository includes a helper script `./dev.sh` to automate these commands (`./dev.sh setup`, `./dev.sh redis`, `./dev.sh worker`, `./dev.sh api`, `./dev.sh web`).

---

### Model Downloads & Offline Stub Mode

- **Live Model Weights:** On initial execution, active neural networks are downloaded directly from the Hugging Face Hub into `~/.cache/huggingface`. The repository's `pre_trained_models/` (or `reference-models/`) directory stores offline reference checkpoints.
- **Fast Testing with Stub Mode:** To test the application UI, API routes, and task pipelines without downloading multi-gigabyte models, set:
  ```bash
  MML_DETECTOR_BACKEND=stub
  ```
  In stub mode, the backend returns fixed, deterministic scores instantly without loading PyTorch weights.

---

## 6. Environment Configuration

Core operational settings are declared in `functional-ui-models-backend/.env.example`. The most important variables include:

| Variable | Default Value | Purpose |
| :--- | :--- | :--- |
| `MML_ENV` | `development` | Operating environment (`development`, `production`, `test`). |
| `MML_DETECTOR_BACKEND` | `pytorch` | Inference backend: `pytorch` for live models, `stub` for simulated testing. |
| `MML_DEVICE` | `cpu` | Inference device (`cpu` or `cuda`). |
| `MML_TORCH_THREADS` | `4` | Maximum intra-op CPU threads per Celery worker. |
| `MML_BAND_LOW` | `0.35` | Scores below this threshold indicate `likely_real`. |
| `MML_BAND_HIGH` | `0.65` | Scores above this threshold indicate `likely_fake`. |
| `MML_MAX_IMAGE_MB` | `10` | Maximum upload size for static images. |
| `MML_MAX_AUDIO_MB` | `25` | Maximum upload size for audio recordings. |
| `MML_MAX_VIDEO_MB` | `100` | Maximum upload size for video files. |
| `MML_DATABASE_URL` | `sqlite:///./app.db` | Database connection string (use PostgreSQL in production). |
| `MML_REDIS_URL` | `redis://localhost:6379/0` | Redis broker and state storage URL. |
| `MML_JWT_SECRET` | *(empty)* | Secret key used to sign OAuth session JWTs (required in production). |
| `GOOGLE_CLIENT_ID` | *(empty)* | Google OAuth 2.0 client ID for authenticated access. |

Refer to [`functional-ui-models-backend/.env.example`](functional-ui-models-backend/.env.example) for the full list of configuration options.

---

## 7. Running with Docker

### Production Multi-Container Compose Stack

A complete production topology is defined in `functional-ui-models-backend/docker-compose.prod.yml`, running 9 coordinated services:
- `proxy`: Nginx reverse proxy routing web and `/api/` traffic.
- `api`: FastAPI web application running under Uvicorn.
- `migrate`: One-shot container running Alembic migrations prior to API boot.
- `worker-fast`: Celery worker for synchronous image and audio inference.
- `worker-video`: Celery worker dedicated to multi-frame video extraction.
- `beat`: Celery Beat scheduler executing hourly upload retention sweeps.
- `telegram-bot`: Background polling bot client.
- `postgres`: PostgreSQL 16 database.
- `redis`: Redis 7 broker and state cache.

```bash
cd functional-ui-models-backend
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
```

### Single-Container Render Deployment

For single-instance hosting platforms such as Render.com, the root [`Dockerfile`](Dockerfile) and [`start_render.sh`](start_render.sh) package the FastAPI API, background workers, and Celery Beat into a single container runtime.

---

## 8. Testing

Run the test suite across backend, frontend, and client components:

```bash
# Backend checks (from functional-ui-models-backend/backend)
ruff check app tests scripts
mypy app --ignore-missing-imports --disable-error-code=attr-defined --disable-error-code=list-item --disable-error-code=assignment
python -m scripts.check_parity ../frontend
pytest -v

# Frontend checks (from functional-ui-models-backend/frontend)
npm test
npm run build

# Telegram bot tests (from telegram-bot)
pytest tests/test_units.py -v

# Chrome extension tests (from Browser_Extension)
node --test tests/*.test.mjs backend/tests/*.test.mjs
```

---

## 9. Security and Privacy

- **Ephemeral File Lifecycles:** Uploaded images, audio, and video files are written to disk under randomized UUID filenames. Celery worker tasks remove local upload files inside structured `finally` blocks upon completion or failure.
- **Hourly Orphan Sweeps:** An hourly Celery Beat task (`mml.purge_expired`) purges orphaned files older than 1 hour left behind by unexpected worker termination.
- **Database Retention:** Numerical model scores, aggregate verdicts, and base64 heatmap thumbnails persist in PostgreSQL for review until purged by the retention window (`MML_RESULT_RETENTION_DAYS`, default 7 days).
- **Client-Side Processing:** The SHA-256 Integrity Suite and EXIF Metadata Viewer execute entirely inside browser memory using the Web Crypto API and local ArrayBuffer readers. Files evaluated in these tools are never transmitted to the backend.
- **Access Control:** Public forensic triage routes operate without credentials. Where enabled, Google OAuth 2.0 with signed JWTs enforces role-based authorization for administrative access.
- **Redacted Logging:** Application logs record request IDs, timestamps, and stage execution latencies; file contents and media byte streams are excluded from log outputs.

---

## 10. Known Limitations

- **Probabilistic Signals:** Detection scores represent statistical forensic indicators rather than mathematical proof of authenticity or origin.
- **CPU Latency:** Video processing latency on multi-core CPUs typically ranges from 15 to 45 seconds depending on frame resolution and the number of faces detected.
- **Metadata Availability:** Many social media platforms strip EXIF metadata upon upload, which limits the availability of camera and GPS tags on web images.
- **Frame Sampling:** Video analysis inspects 24 evenly spaced frames across the clip rather than evaluating the entire temporal sequence.

---

## 11. Contributing

1. Create a feature branch from `main`: `git checkout -b feature/your-feature-name`.
2. Format code and verify lint checks: `ruff check app tests scripts`.
3. Check type safety: `mypy app`.
4. Ensure schema parity: `python -m scripts.check_parity ../frontend`.
5. Run the test suite: `pytest -v` and `npm test`.
6. Submit a pull request with a concise description of changes.

---

## 12. License

Distributed under the MIT License.

---

## 13. Documentation

- [System Design Document](docs/system-design/system-design-document.md): Complete architectural specifications, layer interactions, and design decisions.
- [Browser Extension Guide](Browser_Extension/README.md): Chrome Manifest V3 configuration, offscreen audio capture, and side panel usage.
- [Telegram Bot Guide](telegram-bot/README.md): Telegram bot registration, configuration, and command reference.
- [Coding Standards & Invariants](CLAUDE.md): Repository coding conventions, architectural invariants, and style guidelines.
