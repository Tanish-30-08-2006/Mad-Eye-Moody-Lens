# Load test (H1): stub stack, 3 Dec 2026

Made with the committed script `functional-ui-models-backend/backend/load/locustfile.py` against `scripts/stub_stack.py` (Redis, one Celery worker on every queue with `--pool=solo`, one uvicorn API, stub detectors; classical forensics, C2PA and explanation stubs run for real).

- **Load:** 50 virtual users, spawn rate 10/s, 90 s per scenario, 0.5–2 s think time. Traffic per user: images (half unique, half one repeated file for the result cache), 5 s audio, a 3 s video (202, then polling), `/health` + `/models`.
- **Machine:** MacBook Air (Apple silicon), macOS, Python 3.12. Client and server on the same machine, so latencies are pessimistic.
- **Scenarios:** `capacity` (rate limits off: how much the single worker absorbs) and `rate-limits` (limits on: all 50 users share one IP, so most uploads are refused with 429 by design).
- **Not a model benchmark:** no inference runs. Real-model latency and accuracy come from `python -m bench`.

| Scenario | Endpoint | Requests | Failures | Median ms | p95 ms | p99 ms |
|---|---|---:|---:|---:|---:|---:|
| capacity | GET /health | 371 | 0 | 2 | 39 | 77 |
| capacity | GET /jobs/{id} | 388 | 0 | 3 | 55 | 100 |
| capacity | GET /models | 371 | 0 | 2 | 41 | 130 |
| capacity | POST /analyze/audio | 715 | 0 | 40 | 140 | 2300 |
| capacity | POST /analyze/image | 1444 | 0 | 140 | 1500 | 3800 |
| capacity | POST /analyze/video | 377 | 0 | 48 | 170 | 260 |
| capacity | Aggregated | 3666 | 0 | 36 | 1100 | 3000 |
| rate-limits | GET /health | 400 | 0 | 3 | 8 | 14 |
| rate-limits | GET /jobs/{id} | 9 | 0 | 2 | 4 | 4 |
| rate-limits | GET /models | 400 | 0 | 3 | 5 | 11 |
| rate-limits | POST /analyze/audio | 17 | 0 | 110 | 4454 | 4454 |
| rate-limits | POST /analyze/audio [429] | 847 | 0 | 5 | 11 | 14 |
| rate-limits | POST /analyze/image | 43 | 0 | 3300 | 4500 | 4600 |
| rate-limits | POST /analyze/image [429] | 1691 | 0 | 4 | 10 | 13 |
| rate-limits | POST /analyze/video | 5 | 0 | 52 | 237 | 237 |
| rate-limits | POST /analyze/video [429] | 432 | 0 | 5 | 10 | 13 |
| rate-limits | Aggregated | 3844 | 0 | 4 | 10 | 380 |

**Reading it**
- **No failures in either scenario:** no 5xx, no wrong bodies, no timeouts. 429 rows are counted separately as expected behaviour.
- **Capacity:** the single worker absorbed every request; no 503 (queue full) appeared at this load. Image uploads are the slowest path (they wait for the worker); repeated images return from the result cache.
- **Rate limits:** with one shared IP, uploads beyond the per-minute budget get 429 within a few milliseconds, while `/health` and `/models` stay fast, so a flood does not slow the rest of the API.

Raw Locust output: `*_stats.csv`, `*_stats_history.csv`, `*_failures.csv`, `*_exceptions.csv`.
