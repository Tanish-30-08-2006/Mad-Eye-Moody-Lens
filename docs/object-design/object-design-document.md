# Object Design Document: Mad-Eye Moody Lens

**Project:** Mad-Eye Moody Lens  
**Course:** DA-IICT IT314 Software Engineering  
**Version:** 1.1  
**Date:** December 2026  
**Authors:** Student Engineering Team  

---

## 1. Introduction

This document outlines the core logical objects, responsibilities, and interactions in **Mad-Eye Moody Lens**. It complements the [System Design Document](../system-design/system-design-document.md) by focusing on application and domain objects rather than system-wide architecture or deployment structure.

---

## 2. Object Design Overview

Application objects fall into five groups:

- **Frontend Objects:** Web application views, state tracking, result displays, and browser utility pages.
- **Domain Data Objects:** Persistent records (`User`, `Job`, `Analysis`) representing accounts, background tasks, and verification outcomes.
- **Analysis & Processing Services:** Backend services coordinating requests, analysis workflows, verdict scoring, results, and duplicate comparison.
- **Detector Components:** Shared detector interface, registry, and model wrappers for image, face, audio, and video checks.
- **Forensic Utilities & Clients:** Browser-based inspection utilities alongside the Chrome extension and Telegram bot.

---

## 3. Main Objects and Responsibilities

| Object / Component | Represents | Main Responsibilities |
| :--- | :--- | :--- |
| **User** | Optional registered account | Holds user identity, credentials, and access role for authenticated operations. |
| **Job** | Asynchronous analysis task | Tracks long-running video analysis progress and links to the completed result. |
| **Analysis** | Completed verification outcome | Holds media type, overall verdict, confidence scores, and summary metadata. |
| **Detector Components** | Model wrappers and registry | Wrap pre-trained image, face, audio, and video models behind a common interface. |
| **Analysis & Processing Services** | Workflow and comparison services | Coordinate requests, run analysis pipelines, calculate verdicts, save results, and compare image batches. |
| **Storage Components** | Database, task queue, and file store | Persist domain records, manage background task queues, and temporarily hold media and heatmaps. |

---

## 4. Object Relationships

Client interfaces interact with coordination services instead of accessing models or storage directly:

- **Clients** send media-analysis or duplicate-comparison requests to **Backend Services**, while running local forensic utilities in the browser.
- **Coordination Services** place uploads in temporary **Storage**, create **Job** records for longer video tasks, and invoke **Analysis Pipelines**.
- **Analysis Pipelines** call **Detector Components** and persist finished **Analysis** records and visual explanations.
- **Duplicate Comparison** runs in a dedicated backend service without queuing a **Job**.

### High-Level Object Relationship Diagram

```mermaid
flowchart LR
    Client["Client Interfaces (Web / Extension / Bot)"]
    BrowserTools["Browser Forensic Tools (SHA-256 / EXIF / Signature / Hex)"]
    Services["Backend Services & Pipelines"]
    DupService["Duplicate Comparison Service"]
    Detectors["Detector Components"]
    Storage["Temporary Storage"]
    DB["Database & Task Queue"]

    Client --> BrowserTools
    Client --> Services
    Client --> DupService

    Services --> Storage
    Services --> DB
    Services --> Detectors
    Detectors --> Storage
```

### Media-Analysis Request Flow

```mermaid
sequenceDiagram
    actor User
    participant Client
    participant Service as "Backend Service"
    participant Queue as "Storage & Queue"
    participant Pipeline as "Analysis Pipeline"
    participant Detector as "Detectors"
    participant DB as "Database"

    User->>Client: Submit media
    Client->>Service: Request analysis
    Service->>Queue: Store upload and queue task
    opt Video analysis
        Service->>DB: Create Job record
        Service-->>Client: Return Job status for polling
    end
    Queue->>Pipeline: Deliver task and upload
    Pipeline->>Detector: Score media
    Detector-->>Pipeline: Return scores and heatmaps
    Pipeline->>DB: Save Analysis and heatmaps
    Pipeline->>Queue: Remove temporary upload
    DB-->>Client: Return final Analysis
```

---

## 5. Data Objects

Three core records are stored in the database without keeping raw uploaded media:

- **User:** Account identity and authorization role when authentication is enabled.
- **Job:** Execution state and progress for background video tasks.
- **Analysis:** Final verification outcome—media category, verdict, and model scores.

Temporary uploads and generated visual explanations reside in short-lived file storage and are deleted after processing or expiry.

---

## 6. Feature-wise Object Design

| Feature | Execution | Main Objects Involved | Responsibility |
| :--- | :--- | :--- | :--- |
| **Image Analysis** | Backend | Client View, Analysis Service, Image & Face Detectors, Results Service | Scores images and faces, produces attention heatmaps, and saves `Analysis`. |
| **Audio Analysis** | Backend | Client View, Analysis Service, Audio Detector, Results Service | Checks speech clips for synthetic patterns and saves `Analysis`. |
| **Video Analysis** | Backend | Client View, Job Tracker, Video Pipeline, Video/Face/Audio Detectors, Results Service | Tracks progress via a `Job`, checks frames and audio, and saves `Analysis`. |
| **Duplicate Image Detector** | Backend Service + Browser PDF | Duplicate View, Backend Comparison Service, PDF Report Generator | Compares batches on the backend (SHA-256 and perceptual hashing); exports PDF reports in the browser. |
| **SHA-256 Generator & Comparator** | Browser | SHA-256 Page, Hashing & Manifest Modules | Generates file hashes, compares files, and verifies manifests locally. |
| **EXIF Metadata Viewer** | Browser | EXIF Viewer Page, Metadata Extractor & Exporter | Extracts and displays camera, date, and GPS metadata locally. |
| **File Signature Analyzer** | Browser | Signature Analyzer Page, Signature & Metadata Matchers | Checks header bytes locally to detect format and flag extension or MIME mismatches. |
| **Hex Viewer** | Browser | Hex Viewer Page, File Reader, Search & Grid Views | Displays local files in read-only hex/ASCII form with search, selection, and signature highlighting from File Signature Analyzer. |

---

## 7. Client-side Object Design

- **React Web Frontend:** Handles navigation, media submission, job polling, result views, optional browser-direct external models, and all local forensic tools.
- **Chrome Extension:** Manages popup, side panel, options, and page overlays with a background worker for page scanning, tab audio capture, and local history.
- **Telegram Bot:** Processes media messages via local checks or backend forwarding and replies with verdicts and reports.

---

## 8. Object Design Principles

- **Encapsulation:** Detectors hide model loading behind one interface, and file storage hides local vs. remote backends behind one abstraction.
- **Separation of Responsibilities:** Request handling, ML pipelines, progress tracking, duplicate comparison, and browser utilities live in separate modules.
- **High Cohesion:** Modality detectors sit together on the backend, and each browser utility forms a self-contained module.
- **Low Coupling:** Clients depend only on clean backend request boundaries, background jobs isolate web requests from video processing, and browser tools do not depend on backend storage.

---

## 9. Conclusion

Structuring **Mad-Eye Moody Lens** around clear data objects (`User`, `Job`, `Analysis`), shared detector and storage interfaces, focused backend services, and self-contained browser utilities keeps responsibilities easy to understand and maintain independently.
