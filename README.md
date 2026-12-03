# <img src="functional-ui-models-backend/frontend/public/android-chrome-512x512.png" alt="Mad-Eye Moody Lens logo" width="60" height="60" align="absmiddle" /> Mad-Eye Moody Lens

**Multi-Modal Media Verification & Deepfake Detection Engine**

[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PyTorch](https://img.shields.io/badge/PyTorch-2.0+-EE4C2C.svg?logo=pytorch&logoColor=white)](https://pytorch.org)
[![Celery](https://img.shields.io/badge/Celery-5.4+-37814A.svg?logo=celery&logoColor=white)](https://docs.celeryq.dev)
[![React](https://img.shields.io/badge/React-18.0+-61DAFB.svg?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5+-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Manifest V3](https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-4285F4.svg?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](#12-license)
[![Demo Video](https://img.shields.io/badge/Demo%20Video-YouTube-FF0000.svg?logo=youtube&logoColor=white)](https://youtu.be/wa5iFNga7JM)

Mad-Eye Moody Lens is a multi-modal deepfake detection and digital forensics web application for images, audio, and video. It runs neural network inference on CPU workers via Celery and handles lightweight forensic utilities directly in the browser.

**Demonstration Video:** [Watch the walkthrough on YouTube](https://youtu.be/wa5iFNga7JM)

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

Mad-Eye Moody Lens pairs pre-trained detection models with client-side forensic tools in a single interface:
- **Image analysis** combines a Swin Transformer for whole-image artifacts with an EfficientNet-B0 face detector and Grad-CAM heatmaps.
- **Audio analysis** inspects 16 kHz audio clips in short windows using Wav2Vec2.
- **Video analysis** samples 24 frames across each clip to score faces and the audio track in the background.

### Access Model
- **Public Access:** Users can analyse media directly without creating an account.
- **Authenticated Roles:** When configured, Google OAuth 2.0 and JWTs enable `analyst` and `admin` roles for administrative routes and audit logs.

---

## 2. Features

| Feature | Target Media | Processing Model | Scope & Output |
| :--- | :--- | :--- | :--- |
| **Image Deepfake Detection** | JPEG, PNG, WebP (up to 10 MB) | Synchronous HTTP | Classifies whole images and face crops with Grad-CAM heatmaps. |
| **Video Deepfake Detection** | MP4, WebM, MOV (up to 100 MB) | Asynchronous Task | Samples 24 frames to score faces and the audio track. |
| **Audio Deepfake Detection** | WAV, MP3, AAC, FLAC (up to 25 MB) | Synchronous HTTP | Scores speech clips across 4.0-second windows. |
| **Duplicate Image Detection** | 2 to 20 images (JPEG, PNG, WebP) | Backend (Synchronous HTTP) | Groups exact duplicates (SHA-256), compares similar images (pHash), and exports PDF reports. |
| **SHA-256 Integrity Suite** | Any file format | Client-Side (Browser) | Computes SHA-256 hashes, compares files, and exports JSON manifests. |
| **EXIF Metadata Viewer** | JPEG, TIFF | Client-Side (Browser) | Reads camera, exposure, and GPS tags with JSON export. |
| **File Signature Analyzer** | Any file format | Client-Side (Browser) | Checks magic bytes against file extension and MIME type to flag mismatches, unknown formats, or header issues. |
| **Hex Viewer** | Any file format (read-only) | Client-Side (Browser) | Inspects hex and ASCII bytes with offsets, navigation, search, selection, and signature highlighting. |
| **Chrome Extension (MV3)** | Webpage images & tab audio | Client-Side & Background | Scans page images via context menu, captures tab audio, and tracks history. |
| **Telegram Forensics Bot** | Photos, audio clips, videos | Client / Webhook | Forwards media to the backend API and returns analysis summaries. |

---

## 3. System Architecture

The backend separates HTTP handling from CPU-heavy ML inference workers:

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

1. **Client Tier:** React 18 web app, Chrome extension, and Telegram bot. SHA-256 Integrity Suite, EXIF Metadata Viewer, File Signature Analyzer, and Hex Viewer run locally in the browser without uploading files.
2. **Ingress Gateway:** Nginx serves the web frontend on port 8080 and proxies `/api/` calls to FastAPI on port 8000.
3. **Queue & Broker:** Redis 7 handles task queues (`inference.fast`, `inference.video`, `maintenance`), worker heartbeats, and rate limits.
4. **Worker Pool:** Celery workers run PyTorch inference with `MML_TORCH_THREADS=4` to prevent CPU starvation.
5. **Storage Layer:** PostgreSQL (or SQLite) stores job records and scores, while deepfake uploads stay on disk only during processing.

Media deepfake analysis and Duplicate Image Detection run on the backend—Duplicate Image Detection compares uploaded image batches in backend memory rather than in the browser.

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
| **Client Forensics** | Web Crypto API, jsPDF, File & ArrayBuffer APIs | Browser-local SHA-256 hashing, EXIF parsing, binary signature analysis, hex inspection, and PDF export |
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

- **Temporary Uploads:** Uploaded media for deepfake analysis is written under UUID filenames and deleted by Celery tasks when processing finishes or fails.
- **Orphan Cleanup:** An hourly Celery Beat job (`mml.purge_expired`) removes leftover upload files older than 1 hour.
- **Database Retention:** Scores, verdicts, and base64 heatmap thumbnails remain in the database until purged after `MML_RESULT_RETENTION_DAYS` (default 7 days).
- **Client-Side Utilities:** SHA-256 Integrity Suite, EXIF Metadata Viewer, File Signature Analyzer, and Hex Viewer process files in browser memory without uploading them; the Hex Viewer is read-only and never modifies original files.
- **Duplicate Comparison:** Duplicate Image Detection uploads selected batches to the backend API, comparing hashes in memory without saving files or results to disk or the database.
- **Access Control:** Public analysis endpoints work without an account; when configured, Google OAuth 2.0 and JWTs handle role-based access for admin routes.
- **Logging:** Logs record request IDs, timestamps, and stage timings without storing file contents or media bytes.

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
- [File Signature Analyzer Guide](functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/README.md): Magic-byte identification, extension/MIME mismatch checks, and Hex Viewer handoff.
- [Hex Viewer Guide](functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/README.md): Read-only hexadecimal and ASCII inspection, navigation, binary search, and signature highlighting.
