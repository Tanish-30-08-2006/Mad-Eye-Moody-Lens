# Mad-Eye Moody Lens Documentation Index

Welcome to the documentation index for **Mad-Eye Moody Lens**, a multi-modal deepfake detection and digital forensics platform built for **DA-IICT IT314 Software Engineering**.

---

## Documentation Structure

```text
docs/
├── README.md                                 # Documentation index and overview (this file)
├── system-design/
│   └── system-design-document.md             # System Design Document
├── object-design/
│   └── object-design-document.md             # Object Design Document
├── eqa-analysis/
│   ├── audio-video-eqa.md
│   ├── audio-video-eqa-test-guide.md
│   ├── duplicate-image-detection-eqa.md
│   ├── duplicate-image-detection-eqa-test-guide.md
│   ├── file-signature-analyzer-eqa.md
│   ├── file-signature-analyzer-eqa-test-guide.md
│   ├── hex-viewer-eqa.md
│   ├── hex-viewer-eqa-test-guide.md
│   ├── image-analysis-eqa.md
│   ├── image-analysis-eqa-test-guide.md
│   ├── image-metadata-exif-viewer-eqa.md
│   ├── image-metadata-exif-viewer-eqa-test-guide.md
│   ├── sha256-generator-comparator-eqa.md
│   └── sha256-generator-comparator-eqa-test-guide.md
├── gui-testing/
│   └── README.md
├── ui-ux-testing/
│   ├── README.md
│   ├── wireframes/
│   ├── interface-screenshots/
│   └── user-workflows/
├── mutation-testing/
│   ├── README.md
│   ├── baseline-results.md
│   ├── commands.md
│   ├── environment.txt
│   ├── final-results.md
│   ├── presentation.md
│   ├── python-freeze.txt
│   ├── repository-inventory.md
│   ├── requirements-light.txt
│   ├── results-table.md
│   ├── stryker.*.config.json
│   ├── survivor-changes.md
│   ├── survivor-ledger.csv
│   └── survivor-triage.md
├── regression-testing/
│   ├── main_regression_testing_report.md
│   ├── regression_test_2.md
│   └── OAuth_RBAC/
│       ├── IMPLEMENTATION_AND_DEPLOYMENT.md
│       └── readme.md
├── unit-subsystem-testing/
│   ├── README.md
│   └── results/
├── integration-testing/
│   ├── README.md
│   ├── integration-tests/test_live_stack.py
│   └── results/
└── white-box-testing/
    ├── FINDINGS.md
    ├── README.md
    └── TESTING.md
```

---

## Design, Architecture & API Reference

- **[System Design Document](system-design/system-design-document.md):** Architectural overview, software layers, subsystem responsibilities, workflows, and key design decisions.
- **[Object Design Document](object-design/object-design-document.md):** Core domain objects (`User`, `Job`, `Analysis`), detector and service collaborations, and feature-wise object responsibilities.

### API Reference & Specifications
- **Backend REST API Contracts & Schemas:** Defined authoritatively in [`functional-ui-models-backend/backend/app/schemas.py`](../functional-ui-models-backend/backend/app/schemas.py), [`routes.py`](../functional-ui-models-backend/backend/app/api/routes.py), and [`auth_routes.py`](../functional-ui-models-backend/backend/app/api/auth_routes.py) (interactive OpenAPI docs served at `/docs` in non-production).
- **API Verification & JUnit Contracts:** Documented in [JUnit API Tests](Junit-Testing/junit-api-tests/README.md) and [JUnit Test Cases](Junit-Testing/Mad_Eye_Moody_Lens_JUnit5_Test_Cases.md).

### System Design Document Summary
- **File:** [`docs/system-design/system-design-document.md`](system-design/system-design-document.md)
- **Scope:** Concise architectural and design documentation reflecting the actual implementation of Mad-Eye Moody Lens.
- **Sections:**
  1. **Introduction and Project Purpose:** Project context, problem statement, and engineering constraints.
  2. **System Overview and Main Features:** Multi-modal analysis pipelines, Grad-CAM explainability, forensic utilities, and client integrations.
  3. **Architecture and Design Approach:** Client-server REST, modular monolith, Celery/Redis asynchronous processing, and client-side utilities.
  4. **Subsystem Responsibilities:** Primary subsystems and their main responsibilities.
  5. **Main Software Layers:** Five logical layers and the asynchronous video request workflow.
  6. **Cohesion, Coupling, and Information Hiding:** Module cohesion, API process decoupling, and normalized interfaces.
  7. **Basic Data and Object Design:** High-level relational data model, transient operational state, and data retention.
  8. **Important Design Decisions:** Core engineering choices regarding models, background tasks, and client-side processing.
  9. **Current Limitations:** Realistic constraints, CPU processing latency, and deployment boundaries.

---

## EQA Analysis & Test Guides

Equivalence Class Analysis (EQA) sheets define valid/invalid input classes per feature, paired with separate step-by-step test guides:

- **Image Analysis:** [EQA Sheet](eqa-analysis/image-analysis-eqa.md) · [Test Guide](eqa-analysis/image-analysis-eqa-test-guide.md)
- **Audio & Video Analysis:** [EQA Sheet](eqa-analysis/audio-video-eqa.md) · [Test Guide](eqa-analysis/audio-video-eqa-test-guide.md)
- **Duplicate Image Detection:** [EQA Sheet](eqa-analysis/duplicate-image-detection-eqa.md) · [Test Guide](eqa-analysis/duplicate-image-detection-eqa-test-guide.md)
- **SHA-256 Generator & Comparator:** [EQA Sheet](eqa-analysis/sha256-generator-comparator-eqa.md) · [Test Guide](eqa-analysis/sha256-generator-comparator-eqa-test-guide.md)
- **Image Metadata & EXIF Viewer:** [EQA Sheet](eqa-analysis/image-metadata-exif-viewer-eqa.md) · [Test Guide](eqa-analysis/image-metadata-exif-viewer-eqa-test-guide.md)
- **File Signature Analyzer:** [EQA Sheet](eqa-analysis/file-signature-analyzer-eqa.md) · [Test Guide](eqa-analysis/file-signature-analyzer-eqa-test-guide.md)
- **Hex Viewer:** [EQA Sheet](eqa-analysis/hex-viewer-eqa.md) · [Test Guide](eqa-analysis/hex-viewer-eqa-test-guide.md)

---

## Testing Documentation

- **Mutation Testing:** [Overview & Scope](mutation-testing/README.md) · [Commands](mutation-testing/commands.md) · [Baseline Results](mutation-testing/baseline-results.md) · [Final Results](mutation-testing/final-results.md) · [Results Table](mutation-testing/results-table.md) · [Survivor Triage](mutation-testing/survivor-triage.md) · [Presentation](mutation-testing/presentation.md) — Evaluates test assertion strength across critical backend, extension, provenance, and forensic modules using `mutmut` and StrykerJS.
- **GUI Testing:** [GUI Test Plan & Procedure](gui-testing/README.md) — Includes File Signature Analyzer and Hex Viewer cases, accessibility, responsive layout, and workflow verification.
- **UI/UX Documentation:** [Wireframes, screenshots, workflows and reliability review](ui-ux-testing/README.md) — Source-derived layouts, actual interface captures, traceability and SRE-oriented review guidance.
- **White-box Testing:** [Audit Summary & Coverage](white-box-testing/README.md) · [Test Commands](white-box-testing/TESTING.md) · [Findings](white-box-testing/FINDINGS.md) — Code-level coverage measurements and defect findings across the backend, frontend, extension, and Telegram bot.
- **Regression Testing:** [Main Regression Report](regression-testing/main_regression_testing_report.md) · [Regression Test 2](regression-testing/regression_test_2.md) · [OAuth & RBAC Regression Guide](regression-testing/OAuth_RBAC/readme.md) · [OAuth & RBAC Deployment Guide](regression-testing/OAuth_RBAC/IMPLEMENTATION_AND_DEPLOYMENT.md) — Full-stack automated suite results, parity/lint verification, and regression methodology.
- **Unit & Sub-system Testing:** [Report](unit-subsystem-testing/README.md) — Unit tests grouped by the seven sub-systems of the System Design Document, with per-sub-system results, backend coverage, and per-test result files.
- **Integration Testing:** [Report](integration-testing/README.md) · [Live-stack Suite](integration-testing/integration-tests/test_live_stack.py) — Contract, in-process and cross-process integration across the sub-system interfaces (stub and real-model stacks), client ↔ backend tests, and a system run with real media.

---

## Key Engineering Highlights

- **Pretrained Models Only:** Uses validated open-source models (Swin Transformer, EfficientNet-B0, Wav2Vec2, and optional SSL-AASIST / AASIST) without custom neural network training.
- **CPU-Constrained Execution:** Operates within standard CPU hosting environments without requiring GPU infrastructure.
- **Separation of API and Inference:** The web API process delegates computationally heavy model inference to Celery background worker processes via Redis.
- **Client-Side Forensics:** Privacy-sensitive utilities (SHA-256 fingerprinting, EXIF metadata extraction, file-signature inspection, and hex viewing) execute locally in the user's browser, avoiding unnecessary uploads.
- **Zero-Login Fallback & Authoritative RBAC:** Supports zero-login anonymous public triage alongside Google OAuth 2.0 + PKCE and backend-authoritative stakeholder RBAC (`Public`, `Journalist`, `Enterprise`, `Government`).
