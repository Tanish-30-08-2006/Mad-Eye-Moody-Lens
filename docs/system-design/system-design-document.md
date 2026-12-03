# System Design Document: Mad-Eye Moody Lens

**Project:** Mad-Eye Moody Lens  
**Course:** DA-IICT IT314 Software Engineering  
**Version:** 2.2 (Engineering Submission)  
**Date:** December 2026  
**Authors:** Student Engineering Team  

---

## 1. Introduction and Project Purpose

Mad-Eye Moody Lens is a digital forensics platform that helps users examine digital media and identify possible signs of AI generation, manipulation, or file-level inconsistency.

The application brings media analysis and file-inspection utilities together in one place.

### Design Goals

- **Accessible:** Make file examination straightforward for users.
- **Modular:** Keep major features organized by responsibility.
- **Privacy-conscious:** Process suitable forensic utilities directly in the browser.
- **Practical:** Use background processing for analysis tasks that take longer.
- **Understandable:** Present results in a clear form that users can review.

---

## 2. System Overview and Main Features

The platform has two main groups of features.

### 2.1 Media Analysis

- **Image Analysis:** Examines images for signs of AI generation or facial manipulation and can highlight suspicious regions.
- **Audio Analysis:** Examines speech recordings for signs of synthetic or manipulated audio.
- **Video Analysis:** Examines selected video frames and the audio track, then combines the findings.

### 2.2 Forensic Utilities

- **Duplicate Image Detector:** Finds exact and visually similar images in a selected group. The interface is part of the web app, but the comparison itself is performed by the backend in memory.
- **SHA-256 Generator and Comparator:** Generates file hashes and compares them to help check file integrity. Processing is performed in the browser.
- **EXIF Metadata Viewer:** Displays available image metadata, such as camera settings and location information. Metadata extraction is performed in the browser.
- **File Signature Analyzer:** Examines file signatures to identify likely file types and possible extension mismatches in the browser.
- **Hex Viewer:** Displays file contents as hexadecimal values and readable text for inspection in the browser.

---

## 3. Overall System Architecture

The project uses a **modular monolithic architecture**. Its features are separated into functional areas, but they operate as parts of one application rather than as many independently deployed services.

The system follows a client–server approach for media analysis. The browser-based forensic utilities perform suitable inspection tasks locally, without sending the selected file to the backend.

### 3.1 High-Level System Workflow

The following diagram shows how the main users, application components, processing services, and storage work together.

```mermaid
flowchart TD
    U[User] --> C[React Web Application]
    U --> E[Chrome Extension]
    U --> T[Telegram Bot]

    C --> G[Application Entry / Backend]
    E --> G
    T --> G

    G --> F{Requested Feature}

    F --> IA[Image Analysis]
    F --> AA[Audio Analysis]
    F --> VA[Video Analysis]
    F --> IA[Image Analysis]
    F --> AA[Audio Analysis]
    F --> VA[Video Analysis]
    F --> DD[Duplicate Image Detection]

    IA --> Q[Redis Task Queue]
    AA --> Q
    VA --> Q

    Q --> W[Background Processing Workers]
    W --> ML[Media Analysis and Detection Models]
    W --> R[Analysis Results]

    DD --> DC[Backend In-Memory Comparison]
    DC --> DR[Duplicate Comparison Results]

    G --> DB[(PostgreSQL Database)]
    W --> DB
    W --> S[(Temporary File Storage)]
    R --> G
    DR --> G
    G --> C

    C --> B[Browser-Based Forensic Utilities]
    B --> FU[SHA-256, EXIF, File Signature and Hex Viewer]
    FU --> OUT[Results Displayed in Browser]
```

**How the workflow operates:**

1. The user accesses the platform through the web application or a supported client.
2. Media-analysis requests are received by the backend and directed to the relevant feature.
3. Tasks that require longer processing are placed in a queue managed by Redis.
4. Background workers perform the required analysis and produce results.
5. Duplicate Image Detector requests follow a separate backend path. The API compares the submitted images in memory and returns the comparison results; this operation is not shown as a Redis/Celery background task.
6. The backend and workers use the configured database for relevant job and result information. Temporary file storage holds media used by the background analysis workflow.
7. Results are returned to the client and displayed to the user.
8. SHA-256, EXIF, File Signature Analyzer, and Hex Viewer perform their file inspection in the browser. The selected files for these tools do not need to follow the backend media-analysis workflow.

*Note: The diagram presents the overall workflow at a conceptual level. It does not show individual API routes, function names, or internal processing steps.*

### 3.2 Main Technology Stack

| Area | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS | Builds the web interface and user interactions. |
| **Backend** | Python, FastAPI | Receives requests and coordinates application features. |
| **Background Tasks** | Celery | Runs analysis tasks outside the main request flow. |
| **Task Queue** | Redis | Helps manage background tasks and their state. |
| **Database** | PostgreSQL (Neon-hosted deployment) | Stores job information and analysis results. |
| **Machine Learning** | PyTorch, Hugging Face Transformers | Supports image, audio, and video analysis. |
| **Media Processing** | OpenCV, Pillow, Librosa, FFmpeg | Supports image, video, and audio handling. |
| **Additional Clients** | Chrome Extension, Telegram Bot | Provide alternative ways to access analysis features. |

The repository configuration in the supplied ZIP uses PostgreSQL by default for the Docker deployment, supports SQLite for local/testing configurations, and uses local temporary file storage by default (with an optional S3-compatible storage backend). The ZIP does not identify Neon as the configured database provider. If the deployed project uses Neon, it can be named as the hosted PostgreSQL provider in the final deployment-specific version; otherwise, describe it simply as PostgreSQL.

---

## 4. Software Layers

The system can be understood as four logical layers. Each layer has a distinct responsibility and works with the layer below it.

```mermaid
flowchart TD
    P["Presentation Layer<br/>React Web App • Chrome Extension • Telegram Bot"]
    A["Application Layer<br/>Feature Coordination • Request Handling"]
    D["Domain and Processing Layer<br/>Media Analysis • Forensic Utilities"]
    I["Infrastructure Layer<br/>Redis • Neon / PostgreSQL • File Storage"]

    P --> A
    A --> D
    D --> I
```

### Layer Responsibilities

- **Presentation Layer**
  - Provides the interfaces through which users access the system.
  - Handles file selection and displays progress and results.

- **Application Layer**
  - Coordinates the requested feature.
  - Connects the user interface with the required processing services.

- **Domain and Processing Layer**
  - Contains the main media-analysis and forensic operations.
  - Produces the results for each feature.

- **Infrastructure Layer**
  - Provides shared support for task management, data storage, and temporary files.
  - Includes Redis and the PostgreSQL database.

These are logical layers, not separate applications or deployment units.

---

## 5. Subsystem Responsibilities

| Subsystem | Main Responsibility |
| :--- | :--- |
| **User Interfaces** | Accepts user input, supports file selection, and displays results. |
| **Backend** | Receives requests and coordinates the required feature. |
| **Media Analysis** | Handles image, audio, and video analysis. |
| **Task Management** | Manages longer-running background work. |
| **Forensic Utilities** | Provides duplicate detection through the backend, plus browser-based hash comparison, metadata inspection, file signature analysis, and hex viewing. |
| **Database and Storage** | Keeps relevant job and result information and temporarily holds files during processing. |
| **Client Integrations** | Provides access through the Chrome extension and Telegram bot. |

---

## 6. Design Principles

### 6.1 High Cohesion

- Each subsystem focuses on a related set of responsibilities.
- Media analysis and forensic utilities are organized as distinct functional areas.
- Related operations are kept together.

### 6.2 Low Coupling

- The user interface does not need to know the internal details of media processing.
- Background workers handle longer tasks separately from the initial user request.
- Browser-based utilities can perform suitable inspections without depending on the server-side analysis workflow.

### 6.3 Information Hiding

- Each feature presents a clear workflow while keeping its internal processing details separate.
- Users see the results without needing to understand the underlying implementation.
- Shared infrastructure provides common support for storage and task management.

---

## 7. Basic Data and Object Design

The system works with a few main types of information:

- **Uploaded File:** A file selected for media analysis.
- **Analysis Result:** The findings produced by an analysis feature.
- **Job Information:** The status and progress of a task that takes longer to complete.
- **Forensic Utility Result:** Information produced by tools such as hash comparison, metadata inspection, file signature analysis, and hex viewing.

### Object Design Approach

- Related classes and components are grouped according to their responsibilities.
- Each feature manages its own main operations.
- Common functionality is shared where appropriate.
- Clear boundaries help keep communication between components understandable.

Detailed class, object, sequence, and component diagrams are covered separately.

---

## 8. Important Design Decisions

| Decision | Approach | Reason |
| :--- | :--- | :--- |
| **Overall Architecture** | Modular monolith | Keeps the application organized without unnecessary deployment complexity. |
| **Media Processing** | Background tasks for longer analysis | Prevents lengthy processing from holding up the initial request. |
| **Task Management** | Redis with Celery | Supports queuing and execution of background work. |
| **Forensic Utilities** | Browser-side processing for SHA-256, EXIF, File Signature Analyzer, and Hex Viewer; backend processing for Duplicate Image Detector | Keeps local inspection tasks on the device while using the implemented backend comparison service for batches of images. |
| **Data Storage** | PostgreSQL database and temporary file storage | Keeps job and result information while supporting file processing. |
| **Subsystem Structure** | Separate functional areas | Makes the system easier to understand, maintain, and extend. |

---

## 9. Current Limitations

- **Analysis Is Indicative:** Automated results provide forensic indicators and should not be treated as absolute proof.
- **Processing Time:** Video analysis can take longer because it examines multiple frames and the audio track.
- **Temporary File Handling:** Uploaded media is used during processing and is not intended to be permanent user file storage.
- **Model Limitations:** Detection quality depends on the models and the quality of the submitted media.
