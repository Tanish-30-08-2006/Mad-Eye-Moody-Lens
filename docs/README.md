# Mad-Eye Moody Lens Documentation Index

Welcome to the documentation index for **Mad-Eye Moody Lens**, a multi-modal deepfake detection and digital forensics platform built for **DA-IICT IT314 Software Engineering**.

---

## Documentation Structure

```text
docs/
<<<<<<< Updated upstream
├── README.md
├── system-design/
│   └── system-design-document.md
├── object-design/
│   └── object-design-document.md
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
├── 07-ui-ux/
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
│   └── OAuth_RBAC/readme.md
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
=======
├── README.md                                 # Documentation index and overview (this file)
├── api-reference.md                          # Backend REST API specification & schemas
└── system-design/
    └── system-design-document.md             # System Design Document
>>>>>>> Stashed changes
```

---

<<<<<<< Updated upstream
## Design & Architecture

- **[System Design Document](system-design/system-design-document.md):** Architectural overview, software layers, subsystem responsibilities, workflows, and key design decisions.
- **[Object Design Document](object-design/object-design-document.md):** Core domain objects (`User`, `Job`, `Analysis`), detector and service collaborations, and feature-wise object responsibilities.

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
- **UI/UX Documentation:** [Wireframes, screenshots, workflows and reliability review](07-ui-ux/README.md) — Source-derived layouts, actual interface captures, traceability and SRE-oriented review guidance.
- **White-box Testing:** [Audit Summary & Coverage](white-box-testing/README.md) · [Test Commands](white-box-testing/TESTING.md) · [Findings](white-box-testing/FINDINGS.md) — Code-level coverage measurements and defect findings across the backend, frontend, extension, and Telegram bot.
- **Regression Testing:** [Main Regression Report](regression-testing/main_regression_testing_report.md) · [Regression Testing Guide](regression-testing/OAuth_RBAC/readme.md) — Full-stack automated suite results, parity/lint verification, and regression methodology.
- **Unit & Sub-system Testing:** [Report](unit-subsystem-testing/README.md) — Unit tests grouped by the seven sub-systems of the System Design Document, with per-sub-system results, backend coverage, and per-test result files.
- **Integration Testing:** [Report](integration-testing/README.md) · [Live-stack Suite](integration-testing/integration-tests/test_live_stack.py) — Contract, in-process and cross-process integration across the sub-system interfaces (stub and real-model stacks), client ↔ backend tests, and a system run with real media.
=======
## Document Summary

### [API Reference](api-reference.md)
* **File:** [`docs/api-reference.md`](api-reference.md)
* **Scope:** Backend REST API specifications, routes, request models, response schemas, and representative cURL examples.

### [System Design Document](system-design/system-design-document.md)
* **File:** [`docs/system-design/system-design-document.md`](system-design/system-design-document.md)
* **Scope:** Concise architectural and design documentation reflecting the actual implementation of Mad-Eye Moody Lens.
* **Sections:**
  1. **Introduction and Project Purpose:** Project context, problem statement, and engineering constraints.
  2. **System Overview and Main Features:** Multi-modal analysis pipelines, Grad-CAM explainability, forensic utilities, and client integrations.
  3. **Architecture and Design Approach:** Client-server REST, modular monolith, Celery/Redis asynchronous processing, and client-side utilities.
  4. **Subsystem Responsibilities:** Primary subsystems and their main responsibilities.
  5. **Main Software Layers:** Five logical layers and the asynchronous video request workflow.
  6. **Cohesion, Coupling, and Information Hiding:** Module cohesion, API process decoupling, and normalized interfaces.
  7. **Basic Data and Object Design:** High-level relational data model, transient operational state, and data retention.
  8. **Important Design Decisions:** Core engineering choices regarding models, background tasks, and client-side processing.
  9. **Current Limitations:** Realistic constraints, CPU processing latency, and open public access.

---

## Key Engineering Highlights

* **Pretrained Models Only:** Uses validated open-source models (Swin Transformer, EfficientNet-B0, and Wav2Vec2) without custom neural network training.
* **CPU-Constrained Execution:** Operates within standard CPU hosting environments without requiring GPU infrastructure.
* **Separation of API and Inference:** The web API process delegates computationally heavy model inference to background worker processes.
* **Client-Side Forensics:** Privacy-sensitive utilities (SHA-256 fingerprinting and EXIF metadata extraction) execute locally in the user's browser, avoiding unnecessary file uploads.
* **Zero User Accounts:** The active deployed system operates on the main branch in an open, public mode without user accounts or password stores.
>>>>>>> Stashed changes
