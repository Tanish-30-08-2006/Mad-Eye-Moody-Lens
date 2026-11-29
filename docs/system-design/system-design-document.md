# System Design Document: Mad-Eye Moody Lens

**Project:** Mad-Eye Moody Lens  
**Course:** DA-IICT IT314 Software Engineering  
**Version:** 2.1 (Engineering Submission)  
**Date:** November 2026  
**Authors:** Student Engineering Team  

---

## 1. Introduction and Project Purpose

Mad-Eye Moody Lens is an automated digital forensics web platform developed for the DA-IICT IT314 Software Engineering course. The system helps users evaluate whether an uploaded image, audio clip, or video appears authentic or synthetically generated and manipulated by AI.

With the widespread availability of generative diffusion models, facial manipulation tools, and synthetic speech synthesis, verifying media authenticity has become a practical challenge. Our goal was to build a multi-modal verification tool under realistic student engineering constraints:

* **Pretrained Models Only:** We do not train custom neural networks. We integrate established, open-source pretrained models (Swin Transformer, EfficientNet-B0, and Wav2Vec2) behind uniform software interfaces. Model outputs provide probabilistic forensic indicators rather than absolute proof of authenticity.
* **CPU-Centric Execution:** The system is designed to run in standard CPU environments without requiring dedicated GPU infrastructure.
* **Temporary Media Handling:** Uploaded media files are stored in a temporary upload directory while being processed. The persistent database does not store raw media bytes; it records analytical results (verdicts, probabilities, model identification, timestamps, and task-specific score breakdowns) and job tracking records.
* **Zero-Login Public Access:** The core application operates on the current main branch as an open utility without mandatory user accounts, registration, or sign-in barriers.

---

## 2. System Overview and Main Features

The system combines server-side model inference with browser-local forensic utilities across three primary media types:

```
+-----------------------------------------------------------------------------------+
|                              MAD-EYE MOODY LENS                                   |
+-----------------------------------------------------------------------------------+
|  1. Image Analysis       |  2. Audio Analysis       |  3. Video Analysis          |
|  - Synthetic image check |  - Sliding audio windows |  - Sampled frame analysis   |
|  - Face manipulation     |  - Speech model scoring  |  - Face & audio inspection  |
|  - Grad-CAM heatmap      |  - Segment timeline      |  - Asynchronous background  |
+--------------------------+--------------------------+-----------------------------+
|  4. Batch Duplicate      |  5. SHA-256 Utility      |  6. EXIF Metadata Viewer    |
|  - Exact SHA-256 matches |  - Web Crypto API        |  - Browser-local parsing    |
|  - Visual pHash matches  |  - Side-by-side compare  |  - GPS coordinate mapping   |
|  - Downloadable PDF      |  - Manifest verification |  - Map link generation      |
+-----------------------------------------------------------------------------------+
```

### 2.1 Media Analysis Pipeline

* **AI-Generated Image Detection:** Evaluates synthetic diffusion patterns across the entire image using a Swin Transformer model (`Organika/sdxl-detector`).
* **Face Manipulation Detection:** Detects facial bounding boxes using OpenCV Haar cascades and evaluates each face crop for manipulation boundaries using an EfficientNet-B0 convolutional network (`Xicor9/efficientnet-b0-ffpp-c23`).
* **Synthetic Speech Detection:** Converts audio to 16 kHz mono WAV, splits it into sliding windows, and scores each segment using a Wav2Vec2 audio model (`MelodyMachine/Deepfake-audio-detection-V2`).
* **Video Deepfake Detection:** Samples evenly spaced frames across the video, checks detected faces for manipulation, evaluates the extracted audio track, and aggregates the results across the timeline.
* **Grad-CAM Explainability:** Highlights spatial regions that contributed to a face manipulation detection by generating attention coordinates and bounding boxes. The client uses these coordinates to draw an attention heatmap overlay on the original image in the browser.

### 2.2 Forensic Utilities

* **Batch Duplicate Image Detector:** Accepts batches of up to 20 images. It separates files into exact duplicates (matched by SHA-256 hash), visually similar images (matched by perceptual hash with Hamming distance $\le 10$), and unique images. Users can download a structured forensic PDF report generated directly in the browser.
* **SHA-256 Generator & Comparator:** Runs entirely client-side using the browser's native Web Crypto API. It supports single-file hashing, side-by-side hash comparison, and export/verification of a JSON manifest containing file names, sizes, and SHA-256 hashes to verify file integrity against a trusted manifest.
* **Image Metadata & EXIF Viewer:** Reads camera settings, software metadata, and GPS tags client-side using a browser parser. It converts GPS coordinates to decimal values, generates OpenStreetMap links, and exports structured JSON without sending files to the server. (It does not generate a PDF report).

### 2.3 Client Interfaces

* **Web Application:** Single Page Application (SPA) built with React 18, TypeScript, and Vite.
* **Chrome Extension:** An in-browser extension allowing users to inspect images and video URLs directly on web pages or submit files through a side panel, routing requests to supported detection endpoints.
* **Telegram Bot:** A lightweight messaging bot that accepts forwarded photos, audio clips, and videos, submits the media to the backend API, and replies with the formatted verdict.

---

## 3. Architecture and Design Approach

Rather than building a complex set of microservices, we structured the project as a modular monolith with background workers. This keeps deployment simple and runs reliably on standard CPU hardware.

* **Frontend:** Provides an accessible user interface. It handles file selection, displays analysis results and timelines, renders Grad-CAM heatmaps on an HTML5 canvas, and runs the client-side forensic utilities.
* **Backend API:** Acts as the central web server. It handles incoming requests, validates uploaded media, enforces rate limits, coordinates task execution, and returns standardized JSON responses.
* **Background Processing:** Deep learning inference on CPU is computationally intensive. We use background Celery workers coordinated by Redis to process media analysis tasks outside the HTTP request cycle:
  * Single images and audio clips are processed with a brief synchronous wait before returning an immediate result.
  * Multi-frame video jobs are processed asynchronously; the API immediately returns a job identifier, and the frontend polls for live progress.
* **Persistence and Storage:** We use a relational database (PostgreSQL in production, SQLite during testing) to store analysis verdicts, timestamps, and job tracking records. Ephemeral uploaded files are held on disk while being analyzed.
* **Client-Side Processing:** For SHA-256 fingerprinting, EXIF extraction, and visual heatmap rendering, processing takes place directly in the user's browser. This saves server resources and avoids transmitting private metadata to the server.

---

## 4. Subsystem Responsibilities

| Subsystem | Main Responsibility |
| :--- | :--- |
| **Web Frontend** | User interface, file upload handling, verdict visualization, Grad-CAM canvas overlay, and browser-local utilities. |
| **API Gateway** | Request routing, upload stream validation, rate limiting, and standardized JSON error responses. |
| **Media Analysis** | Media preprocessing (face extraction, audio slicing), model inference, score normalization, and Grad-CAM coordinate generation. |
| **Task Management** | Background task queuing, job progress tracking, worker heartbeats, and retention cleanup. |
| **Forensic Utilities** | Client-side cryptographic hashing, EXIF metadata extraction, batch duplicate comparison, and duplicate report PDF creation. |
| **Persistence** | Storing analysis summaries, job tracking states, model version records, and scheduling retention cleanup. |
| **Client Integrations** | Chrome extension for in-page media screening and Telegram bot for messaging-based submissions. |
| **Deployment & CI** | Container setup, cloud deployment, and automated linting, type checks, and contract parity validation. |

---

## 5. Main Software Layers

We organize the software into five logical responsibility boundaries to keep the codebase structured. These represent logical groupings of responsibilities within the repository rather than strictly enforced runtime barriers:

```
[ Presentation Layer ]        -->  React Components, Chrome Extension UI, Telegram Bot
         |
         v
[ API / Interface Layer ]     -->  FastAPI Routes, Pydantic Schemas, Rate Limiting
         |
         v
[ Application Services ]      -->  Pipelines, Verdict Calculation, Job Management, Duplicate Detector
         |
         v
[ Domain / Detector Layer ]   -->  Detector Base Class, Model Wrappers, Face/Audio Preprocessing
         |
         v
[ Infrastructure Layer ]      -->  PostgreSQL / SQLite, Redis, Celery Workers, Ephemeral Disk
```

### Video Analysis Workflow

Because video analysis requires evaluating multiple frames and an audio track on CPU, it is processed asynchronously. The diagram below illustrates how an asynchronous video request moves through the system:

```mermaid
sequenceDiagram
    autonumber
    actor User as User Browser
    participant API as FastAPI Web Server
    participant Redis as Redis Broker & Cache
    participant Worker as Celery Worker
    participant DB as Database (PostgreSQL)

    User->>API: Upload video for analysis
    API->>API: Validate file size & format
    API->>DB: Create initial Job record (status = queued)
    API->>Redis: Enqueue video task & initialize status
    API-->>User: Return HTTP 202 Accepted with job ID

    Worker->>Redis: Pick up task from queue
    Worker->>DB: Mark Job status = running
    Worker->>Redis: Update live status = running
    Worker->>Worker: Sample frames & evaluate faces
    Worker->>Redis: Update live progress & stage
    Worker->>Worker: Score audio track
    Worker->>DB: Save Analysis record & mark Job done
    Worker->>Redis: Update live status = done, progress = 1.0
    Worker->>Worker: Clean up temporary upload file

    loop Polling status
        User->>API: Poll job status by ID
        API->>DB: Query Job record
        API->>Redis: Read live progress & stage
        API-->>User: Return current progress & status (attaches result when done)
    end
```

---

## 6. Cohesion, Coupling, and Information Hiding

### 6.1 Cohesion
Cohesion refers to how closely related the responsibilities within a single module are:
* **Model Wrappers:** Each detector wrapper focuses strictly on loading its specific model and running inference (such as face manipulation inference and its Grad-CAM gradients). It does not handle HTTP requests, multipart streaming, or database persistence.
* **Upload Validation:** File streaming, size limits, and format verification are isolated in a dedicated validation module rather than scattered across endpoint handlers.
* **Independent Forensic Utilities:** Browser utilities (such as the SHA-256 tool and EXIF viewer) operate as self-contained frontend modules that handle files locally without depending on server-side deep learning models.

### 6.2 Coupling
Coupling measures how strongly different software modules depend on one another:
* **API and Worker Decoupling:** The web API process delegates heavy model inference to background worker processes via task queues. This prevents long-running model execution and memory spikes from degrading API responsiveness.
* **Common Detector Interface:** Model pipelines interact with detectors through an abstract base class. This allows deterministic mock stubs to replace real models during automated testing and CI without changing pipeline logic.
* **Contract Parity:** The frontend and backend share matching Pydantic schemas and TypeScript interfaces. An automated script in CI verifies that schemas match, preventing unintended interface breaks.

### 6.3 Information Hiding
Information hiding conceals internal implementation details behind simpler interfaces:
* **Normalized Probability Scores:** Pretrained models use different output vocabularies and label formats. The detector layer maps these diverse outputs into a consistent probability score between 0.0 and 1.0, concealing model-specific label conventions from the rest of the application.
* **Client-Rendered Heatmaps:** Instead of generating and storing rendered heatmap image files on the server, the backend returns only bounding box coordinates and an attention grid. The frontend draws the visual heatmap over the local image in the browser, concealing internal model layer activations.

---

## 7. Basic Data and Object Design

### 7.1 Relational Data Model

The application stores data in two primary database tables:

* **Analyses Table:** Stores final analysis results, including media type (image, audio, or video), the overall verdict (`likely_real`, `uncertain`, or `likely_fake`), composite probability score, individual task score breakdowns, segment timelines, model version metadata, and an expiration timestamp (retained for 7 days by default).
* **Jobs Table:** Tracks background video jobs, recording status (`queued`, `running`, `done`, or `failed`), progress, processing stage, associated analysis identifier, and error messages if processing fails (retained for 24 hours by default).

### 7.2 Transient Operational State

Redis is used for temporary operational data:
* **Worker Heartbeats:** Workers publish periodic heartbeats so the API can check worker availability and report model status without importing machine learning packages.
* **Live Job State:** Stores fast-changing progress and stage values updated during video processing to support responsive client polling.
* **Rate Limiting:** Tracks sliding-window request counts using an HMAC hash of the client IP to avoid storing raw IP addresses.

### 7.3 Media Handling and Data Retention

The database does not store raw media bytes, facial crops, audio streams, EXIF metadata, or client IP addresses. Uploaded media files are written to a temporary upload directory while being processed. Stored database records are periodically purged after their retention windows expire.

---

## 8. Important Design Decisions

| Decision | Chosen Approach | Alternative Considered | Rationale & Trade-off |
| :--- | :--- | :--- | :--- |
| **Model Strategy** | Open-source pretrained models only | Train custom neural networks | Training custom deepfake models requires large datasets, compute clusters, and time beyond the semester schedule. Pretrained models provide verified architectures at zero training cost. |
| **Background Processing** | Celery task queue backed by Redis | In-process background threads | Threads in Python share the same process memory and GIL. Celery isolates heavy inference in worker processes and prevents long tasks from blocking web requests, at the cost of running Redis. |
| **Client-Side Forensics** | Browser Web Crypto and local parsing | Server-side upload and execution | Calculating SHA-256 and parsing EXIF directly in the browser prevents unnecessary network uploads of large batches and avoids server-side storage of user metadata. |
| **Separation of API and Inference** | Lightweight API with workers | Monolithic API running models directly | Isolating model execution in workers keeps web server memory usage low and prevents model initialization issues from affecting API availability. |
| **Deterministic Stub Testing** | Fast mock detector stubs | Requiring real model weights in CI | Deep learning weights are several gigabytes in size. Stub models return predictable scores instantly, allowing unit tests and CI checks to run in seconds without model downloads. |

---

## 9. Current Limitations

1. **No User Accounts or Authentication:** The current main branch does not implement user accounts, registration, or role-based access control. The application operates entirely as an open, public tool where anyone can submit media for analysis.
2. **Sequential Video Processing on CPU:** Because workers run with single concurrency on CPU, multi-frame video analysis takes noticeable processing time depending on duration and resolution. When multiple users submit videos concurrently, jobs are queued and processed sequentially.
3. **Grad-CAM Limited to Face Detection:** Spatial attention heatmaps are available only when a human face is detected in an image or video frame. Non-facial AI images (such as synthetic landscapes or architecture) receive an overall model score without a spatial heatmap overlay.
4. **Ephemeral Cloud Storage:** In our free-tier container cloud deployment, temporary files reside on the container's local disk, which resets when the container restarts. (An S3 storage adapter exists in code but is not active in the default setup).
