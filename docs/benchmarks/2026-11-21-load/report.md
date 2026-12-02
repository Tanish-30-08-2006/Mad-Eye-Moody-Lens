# Load test (H1): stub stack

50 virtual users, spawn rate 10/s, 90s per scenario. These numbers came from an earlier Locust script that was not committed. The committed script with the same traffic mix is `backend/load/locustfile.py` (how to run it is in its docstring); it was re-run on 3 Dec 2026: see [../2026-12-03-load/report.md](../2026-12-03-load/report.md), which supersedes these figures.

- **Stack:** `scripts/stub_stack.py`: Redis, one Celery worker (`--pool=solo`, every queue) and one uvicorn API, stub detectors (no model inference). Classical forensics, C2PA and Grad-CAM stubs run for real.
- **Machine:** Darwin arm64, Python 3.12.6. Client and server on the same machine, so absolute latencies are pessimistic.
- **Traffic per user:** images (half unique, half one repeated file for the D2 cache), 5 s audio, 3 s video (202 + polling), `/health` + `/models`, 0.5–2 s think time.
- **What this is not:** a model benchmark. Real-model latency and memory come from C1 (`python -m bench`) on the demo laptop.

Status columns count responses. 429 = rate limited, 503 = queue full / shedding / not ready, 504 = the 30 s synchronous wait ran out (the job keeps running and is cleaned up). Status counts include requests that finished while Locust shut down, so they can exceed its request count by a few.

## capacity

Rate limits **off**: how much one stub worker absorbs, and how the API refuses the rest.

| Route | Requests | p50 ms | p95 ms | p99 ms | max ms | 200 | 202 |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/analyze/image` | 240 | 500 | 4,300 | 4,800 | 4,887 | 255 | 0 |
| `/analyze/audio` | 82 | 54 | 3,900 | 5,000 | 5,038 | 84 | 0 |
| `/analyze/video` | 20 | 55 | 490 | 490 | 492 | 0 | 21 |
| `/jobs/{id}` | 22 | 6 | 310 | 380 | 384 | 22 | 0 |
| `/health` | 58 | 3 | 250 | 440 | 443 | 59 | 0 |
| `/models` | 58 | 2 | 110 | 230 | 227 | 59 | 0 |
| `Aggregated` | 480 | 42 | 3,700 | 4,700 | 5,038 | 479 | 21 |

**Contract violations** (5xx other than 503/504, error bodies that aren't `{"error"}`, 429/503 without `Retry-After`): none.

**Queue depth** (sampled each second from `/metrics`): peak `inference.fast` 27, `inference.video` 3, `maintenance` 0.

## rate-limits

Rate limits **on** (defaults): all users share one client IP, so they share one bucket.

| Route | Requests | p50 ms | p95 ms | p99 ms | max ms | 200 | 202 | 429 | 503 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/analyze/image` | 958 | 4 | 110 | 8,800 | 11,213 | 24 | 0 | 917 | 23 |
| `/analyze/audio` | 284 | 4 | 89 | 9,000 | 10,157 | 6 | 0 | 271 | 7 |
| `/analyze/video` | 93 | 4 | 93 | 570 | 569 | 0 | 5 | 88 | 0 |
| `/jobs/{id}` | 6 | 6 | 200 | 200 | 201 | 6 | 0 | 0 | 0 |
| `/health` | 196 | 3 | 27 | 180 | 243 | 196 | 0 | 0 | 0 |
| `/models` | 196 | 2 | 9 | 82 | 83 | 196 | 0 | 0 | 0 |
| `Aggregated` | 1733 | 3 | 82 | 8,100 | 11,213 | 428 | 5 | 1276 | 30 |

**Contract violations** (5xx other than 503/504, error bodies that aren't `{"error"}`, 429/503 without `Retry-After`): 
- `/analyze/image`: CatchResponseError('503 without Retry-After') × 23
- `/analyze/audio`: CatchResponseError('503 without Retry-After') × 7

**Queue depth** (sampled each second from `/metrics`): peak `inference.fast` 27, `inference.video` 0, `maintenance` 0.

