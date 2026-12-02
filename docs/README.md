# Mad-Eye Moody Lens Documentation Index

Welcome to the documentation repository for **Mad-Eye Moody Lens**, an automated multi-modal digital forensics and deepfake detection platform developed for the **DA-IICT IT314 Software Engineering** course.

---

## Documentation Structure

```text
docs/
├── README.md
├── system-design/
├── object-design/
├── eqa-analysis/
├── gui-testing/
├── regression_testing/
├── white-box-testing/
├── 06-testing/
│   └── mutation-testing/
├── 07-ui-ux/
│   ├── wireframes/
│   ├── interface-screenshots/
│   └── user-workflows/
└── redesign/
    └── extension/
```

The tree lists documentation areas; supporting files remain in their existing locations.

---

## Document Summary

- [GUI testing](gui-testing/README.md): website test plan, including File Signature Analyzer and Hex Viewer.
- [UI/UX documentation](07-ui-ux/README.md): wireframes, real interface captures, workflows and reliability review.
- [Object design](object-design/object-design-document.md)
- [Regression testing](regression_testing/main_regression_testing_report.md)
- [White-box testing](white-box-testing/README.md)
- [Mutation testing](06-testing/mutation-testing/README.md)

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
* **Client-Side Forensics:** Privacy-sensitive utilities (SHA-256 fingerprinting, EXIF metadata extraction, file signature inspection and hexadecimal byte viewing) execute locally in the user's browser, avoiding unnecessary file uploads.
* **Website UI Evidence:** The UI/UX package records the tested source revision, workflow traceability and capture limitations. Account and role checks are documented separately in [OAuth/RBAC testing](regression_testing/OAuth_RBAC/readme.md).
