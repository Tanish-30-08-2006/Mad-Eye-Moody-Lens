# Mad-Eye Moody Lens

**Mad-Eye Moody Lens** is an automated multi-modal digital forensics and deepfake detection platform developed for the DA-IICT IT314 Software Engineering project.

The system combines pretrained computer vision and audio neural networks with client-side forensic utilities to estimate whether digital media (images, speech clips, or video recordings) has been artificially generated or manipulated.

---

## Repository Structure

```text
Mad-Eye-Moody-Lens/
├── functional-ui-models-backend/ # Core system: React web frontend, FastAPI backend, and Celery workers
│   ├── backend/                  # FastAPI application, Celery background tasks, and model inference pipelines
│   ├── frontend/                 # React (Vite + TypeScript) user interface and forensic tools
│   ├── dev.sh                    # Local development environment launcher script
│   └── docker-compose.prod.yml   # Multi-container production deployment stack
├── Browser_Extension/            # Google Chrome extension (MV3) for in-browser media analysis
├── telegram-bot/                 # Telegram bot client for on-demand media verification
├── reference-models/             # Reference/exploratory model weights preserved from prior research iterations
└── docs/                         # System design, EQA sheets, and engineering documentation
```

---

## Core Capabilities

### 1. Multi-Modal Deepfake Analysis
- **AI-Generated Image Detection:** Full-frame analysis using `Organika/sdxl-detector` (Swin Transformer).
- **Face Manipulation Detection:** Face detection, alignment, and CNN inference via `Xicor9/efficientnet-b0-ffpp-c23` with Grad-CAM visual heatmaps.
- **Synthetic Speech Detection:** Speech audio windowing and classification via `MelodyMachine/Deepfake-audio-detection-V2` (Wav2Vec2).
- **Video Temporal Sampling:** Evenly spaced frame extraction, face detection, and soundtrack analysis.
- **Uncertainty Classification:** Probabilistic calibration mapping scores between 40% and 65% to an explicit *uncertain* verdict.

### 2. Client-Side Forensic Utilities
- **Batch Duplicate Image Detector:** Local perceptual hashing (pHash) and SSIM similarity clustering with downloadable PDF forensic reports.
- **SHA-256 Generator & Comparator:** Cryptographic file integrity verification and structured JSON manifest comparison.
- **Image Metadata & EXIF Viewer:** Browser-side extraction of camera metadata, GPS location mapping, and sanitized JSON exports without server upload.

### 3. Client Integrations
- **Web Platform:** Modern, responsive web interface built with React, Vite, and accessible typography.
- **Chrome Extension:** Seamless browser integration allowing right-click inspection of web media.
- **Telegram Bot:** Direct bot interaction supporting image, audio note, and video submissions.

---

## Reference Models Directory (`reference-models/`)

The `reference-models/` directory at the repository root contains pre-trained and exploratory model assets (`best_vit_model.pth`, `final_model6.h5`, `resnet18 binary model.pth`) preserved from earlier experimentation and benchmark phases.

> [!NOTE]
> The active production backend does not load these files directly from disk at runtime. Instead, the runtime inference pipeline automatically resolves and caches pinned model checkpoints (`sdxl-detector`, `efficientnet-b0-ffpp-c23`, `Deepfake-audio-detection-V2`) into container volumes (`/models`). The `reference-models/` assets are tracked via Git LFS for academic reproducibility and baseline reference.

---

## Getting Started

To run the application locally or deploy the containerized stack, please refer to the detailed guides:

- **Web App & Backend Setup:** See [`functional-ui-models-backend/README.md`](functional-ui-models-backend/README.md)
- **Chrome Extension Setup:** See [`Browser_Extension/README.md`](Browser_Extension/README.md)
- **Telegram Bot Setup:** See [`telegram-bot/README.md`](telegram-bot/README.md)
- **Architecture & System Design:** See [`docs/README.md`](docs/README.md)

---

## Coursework Notice & Licences

This project is developed as academic coursework for DA-IICT IT314 Software Engineering. Model weights and detection algorithms utilize open-source research checkpoints under their respective research and academic licenses (including CC BY-NC 3.0). It is strictly non-commercial.
