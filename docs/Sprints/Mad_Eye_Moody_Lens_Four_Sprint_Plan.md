# Mad-Eye Moody Lens — Four-Sprint Plan

**Based on:** Current `main` branch. Features were cross-checked against the documentation and implementation files.

## Sprint 1 — Requirements and System Design

**Description:** Define the project scope and agree on how the system will work.

- Functional and non-functional requirements, user stories, and use cases.
- Four roles: Guest/Public, Journalist, Social Media Platform, and Government Official.
- System architecture, user flows, permissions, privacy, APIs, database, and model selection.

## Sprint 2 — Backend and AI Detection

**Description:** Build the backend services and core media-analysis pipelines.

- Image, audio, and video detection with pretrained models, face checks, and Grad-CAM.
- FastAPI endpoints, analysis results, video jobs, Celery workers, and Redis queues.
- Duplicate-image comparison, authentication, OAuth, role permissions, and data cleanup.

## Sprint 3 — Website and Forensic Tools

**Description:** Deliver the web application and its user-facing analysis tools.

- Media upload, progress, results, heatmaps, model status, history, and role-based workspaces.
- External image-provider and ZeroTrue audio options.
- Duplicate Image Detector with PDF reports.
- SHA-256, EXIF Viewer, File Signature Analyzer, and Hex Viewer.

## Sprint 4 — Chrome Extension, Telegram Bot, and Release

**Description:** Complete the other client integrations, test the full system, and prepare it for release.

- Chrome extension: webpage image/video scanning, batch checks, tab-audio capture, uploads, history, and reports.
- Provider integrations: BitMind, ZeroTrue, Custom REST, local audio, and Moody Lens server options where supported.
- Telegram bot: image, audio, and video analysis, status/help/privacy commands, and report downloads.
- Docker deployment, Nginx, database, Redis, workers, security checks, and end-to-end tests.

---

**Final outcome:** A connected web app, AI detection backend, forensic toolkit, Chrome extension, and Telegram bot.
