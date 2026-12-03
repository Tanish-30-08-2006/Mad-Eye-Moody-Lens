# System Design Diagrams: Mad-Eye Moody Lens

This folder holds the detailed UML diagrams for the Mad-Eye Moody Lens project. There are four kinds of diagram, in four folders: class, sequence, activity and state diagrams (17 diagrams in total). Each element in a diagram names the source file it comes from, so a reviewer can check it. Where the code has a notable gap, the diagram says so.

## How the files are organised

Every diagram has two files:

- `*.mmd`: Mermaid source. This is the file to edit.
- `*.svg`: the rendered diagram.

Placeholders in labels use braces (`job:{id}`, `uploads/{uuid}`), because Mermaid strips text in angle brackets.

```
system-design/
├── class-diagrams/      (4 diagrams)
├── sequence-diagrams/   (5 diagrams)
├── activity-diagrams/   (4 diagrams)
└── state-diagrams/      (4 diagrams)
```

## Diagram index

### Class diagrams (`class-diagrams/`)

| Diagram | Scope | Main sources |
| --- | --- | --- |
| [Detector subsystem](class-diagrams/detector-subsystem.svg) ([src](class-diagrams/detector-subsystem.mmd)) | `Detector` base class, the four real detectors, the four stubs, result dataclasses, the lock-guarded registry | `app/detectors/*.py` |
| [API, services and contract](class-diagrams/api-services-and-contract.svg) ([src](class-diagrams/api-services-and-contract.mmd)) | Routes, dispatch, jobs, pipelines, results, heartbeat, Celery tasks, and the `/api/v1` Pydantic schemas | `app/api/routes.py`, `app/services/*.py`, `app/worker/tasks.py`, `app/schemas.py` |
| [Infrastructure and errors](class-diagrams/infrastructure-and-errors.svg) ([src](class-diagrams/infrastructure-and-errors.mmd)) | `Storage` (local/S3), `Settings`, upload validation, rate limiting, the `AnalysisError` hierarchy with HTTP codes | `app/core/*.py`, `app/main.py` |
| [Chrome extension](class-diagrams/chrome-extension.svg) ([src](class-diagrams/chrome-extension.mmd)) | Pages, content script, MV3 service worker, provider adapters, audio monitoring classes, storage | `Browser_Extension/backend/**`, `Browser_Extension/frontend/*.js` |

Where a Python module is made of functions rather than classes, it is drawn with a `<<module>>` stereotype (see the detector subsystem diagram). This shows its public interface without inventing classes that do not exist.

### Sequence diagrams (`sequence-diagrams/`)

| Diagram | Scenario |
| --- | --- |
| [Image analysis](sequence-diagrams/image-analysis.svg) ([src](sequence-diagrams/image-analysis.mmd)) | `POST /analyze/image`: rate limit, capacity check, upload validation, Celery fast queue, image and face detectors, Grad-CAM, result storage, 30 s timeout path, explanation fetch |
| [Video analysis job](sequence-diagrams/video-analysis-job.svg) ([src](sequence-diagrams/video-analysis-job.mmd)) | `POST /analyze/video` returns 202, polling, frame progress, audio and finalising stages, completion and cancellation |
| [Worker start-up and readiness](sequence-diagrams/worker-startup-and-readiness.svg) ([src](sequence-diagrams/worker-startup-and-readiness.mmd)) | How model loading and Redis heartbeats produce `GET /models` and `GET /ready` |
| [Extension: check this page](sequence-diagrams/extension-page-image-scan.svg) ([src](sequence-diagrams/extension-page-image-scan.mmd)) | Popup, then service worker, then content script, then the Mad-Eye Moody Lens provider, with caching and concurrency limits |
| [Extension: server connection test](sequence-diagrams/extension-server-connection-test.svg) ([src](sequence-diagrams/extension-server-connection-test.mmd)) | Saving the local server, the host-permission prompt, and *Test connection* (`/ready` and `/models`), which leads to the verification state |

### Activity diagrams (`activity-diagrams/`)

| Diagram | Process |
| --- | --- |
| [Upload validation](activity-diagrams/upload-validation.svg) ([src](activity-diagrams/upload-validation.mmd)) | Rate limit, capacity, 1 MB streaming with size cap (413), magic-byte sniffing (415), deep check (422), and clean-up |
| [Fast task execution and retry](activity-diagrams/fast-task-execution-and-retry.svg) ([src](activity-diagrams/fast-task-execution-and-retry.mmd)) | `analyze_fast` outcomes, the 2 retries with 5 s and 20 s delays, and the privacy clean-up in `finally` |
| [Video pipeline](activity-diagrams/video-pipeline.svg) ([src](activity-diagrams/video-pipeline.mmd)) | Frame sampling, cancel checks, the silent-soundtrack rule, Grad-CAM on the top 3 frames, aggregation |
| [Extension image analysis](activity-diagrams/extension-image-analysis.svg) ([src](activity-diagrams/extension-image-analysis.mmd)) | `ANALYZE_IMAGE` in the service worker: provider choice, cache, in-flight sharing, concurrency, history |

### State diagrams (`state-diagrams/`)

| Diagram | Object |
| --- | --- |
| [Video job lifecycle](state-diagrams/video-job-lifecycle.svg) ([src](state-diagrams/video-job-lifecycle.mmd)) | `Job`: queued, running (frames, audio, finalising), done/failed, expired |
| [Worker and service readiness](state-diagrams/worker-and-service-readiness.svg) ([src](state-diagrams/worker-and-service-readiness.mmd)) | Detector load state, worker heartbeat key, `/ready` |
| [Upload and result lifecycle](state-diagrams/upload-and-result-lifecycle.svg) ([src](state-diagrams/upload-and-result-lifecycle.mmd)) | Where uploaded bytes live and when they are deleted, and the 7-day result retention |
| [Extension provider verification](state-diagrams/extension-provider-verification.svg) ([src](state-diagrams/extension-provider-verification.mmd)) | `not_configured`, `unverified`, `verified`, `invalid` |

## Naming used consistently across diagrams

| Name in diagrams | Meaning |
| --- | --- |
| `inference.fast` / `inference.video` / `maintenance` | Celery queues (Redis lists) |
| worker-fast / worker-video | Celery worker containers that consume those queues |
| `image`, `face`, `audio`, `video` | Registry keys of the detectors (same keys as `GET /models`) |
| `likely_real`, `uncertain`, `likely_fake` | Server verdicts (`<= 0.35`, between, `>= 0.65`) |
| `likely_not_ai`, `uncertain`, `likely_ai` | The extension's verdict vocabulary, mapped from the server's verdicts |
| `moodylens` | The extension's provider id for this project's API |
