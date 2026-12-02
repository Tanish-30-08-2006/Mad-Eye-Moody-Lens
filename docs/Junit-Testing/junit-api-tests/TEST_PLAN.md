# JUnit 5 Test Plan - Mad Eye Moody Lens `main`

**Branch / commit:** `main` / `38313b684630a3529530770129ab1997e1aacf19`  
**Test type:** Black-box REST API integration testing  
**Framework:** JUnit Jupiter 5  
**Build / reporting:** Maven Surefire  
**Target:** `http://127.0.0.1:8000/api/v1`  
**Detector backend:** `stub`

| ID | Test scenario | Endpoint | Expected result |
|---|---|---|---|
| API-001 | Health response and security headers | `GET /health` | 200; `status=ok`; request ID/security headers |
| API-002 | Service readiness | `GET /ready` | 200 when DB, storage, Redis and both worker queues are ready |
| API-003 | Model catalogue | `GET /models` | 200; image, face, audio and video keys returned |
| API-004 | Valid PNG analysis | `POST /analyze/image` | 200; image result contains media type, verdict, score, analysis ID |
| API-005 | Invalid image bytes | `POST /analyze/image` | 415; standard `{"error": ...}` body |
| API-006 | Valid WAV analysis | `POST /analyze/audio` | 200; synthetic-speech score and segments returned |
| API-007 | PNG bytes submitted as WAV | `POST /analyze/audio` | 415; standard error body |
| API-008 | Video submission and job polling | `POST /analyze/video`, `GET /jobs/{job_id}` | 202; job reaches `done` in healthy stub stack |
| API-009 | Unknown job ID | `GET /jobs/{job_id}` | 404 |
| API-010 | Byte-identical images | `POST /duplicate-detection/compare` | 200; exact duplicate group and pair count |
| API-011 | Only one duplicate input | `POST /duplicate-detection/compare` | 400; at least two images required |
| API-012 | Anonymous user profile | `GET /auth/me` | 200; role `public`, `is_anonymous=true` |
| API-013 | Journalist endpoint without token | `GET /auth/protected/journalist` | 401 |
| API-014 | Privileged government self-registration | `POST /auth/register` | 403; privileged self-registration refused |

## Entry criteria

1. JDK 17+, Maven 3.9+, Docker Compose v2 and host FFmpeg are available.
2. The test overlay is used; the backend is configured with `MML_ENV=test` and `MML_DETECTOR_BACKEND=stub`.
3. Database migration has completed.
4. PostgreSQL, Redis, FastAPI and Celery workers are healthy.
5. `GET /api/v1/ready` returns 200.

## Exit criteria

- All non-skipped JUnit tests pass.
- No unexpected HTTP 5xx responses occur.
- Video job reaches terminal `done` state.
- Maven Surefire XML and text reports are saved.
- The tested commit SHA and environment details are included in the test execution record.
- Python source coverage is calculated separately with Coverage.py/pytest-cov.

## Scope boundary

These JUnit tests exercise the public FastAPI contract from a separate Java process. They do not test Python functions directly and do not validate deepfake model accuracy. Existing Pytest tests remain responsible for internal Python logic and security branches. Real checkpoint/model accuracy testing is a separate experiment requiring pinned model versions, benchmark datasets and documented metrics.
