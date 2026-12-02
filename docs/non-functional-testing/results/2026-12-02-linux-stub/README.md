# Test run 2026-12-02: Linux sandbox, stub detectors

**Purpose:** execute every automated non-functional test and the live runner against a real process stack, before the MacBook run.

## Environment

| Item | Value |
| --- | --- |
| OS | Linux 6.18 x86_64 (cloud sandbox), 2 vCPU |
| Python | 3.13.18 (pytest 9.2, FastAPI 0.165, Celery 5.7, SQLAlchemy 2.0) |
| Node | 22.23 |
| Redis | `redis-server` 127.0.0.1:6379 (E2 only), otherwise `fakeredis` |
| Database | in-memory SQLite (E1), SQLite file migrated with Alembic (E2) |
| Detectors | `MML_DETECTOR_BACKEND=stub`: fixed scores image 0.9, face 0.8, audio 0.2. **No model inference** |
| Commit | `main` @ `da432eb` + the test files of this contribution |

**Limitations:**
- No real model weights, so these latencies exclude inference.
- Not the MacBook, so the absolute numbers do not transfer.
- 2 vCPU, so the concurrency results are conservative.
- The Chrome UI was not exercised. Only the extension's service-worker code ran under Node with a `chrome.*` mock.

## Results

| Suite | Command | Outcome | Raw output |
| --- | --- | --- | --- |
| Backend NFR (E1) | `pytest -m nfr -o addopts="" -v -rxX` | **52 passed, 7 xfailed** (open findings F01 ×4, F02, F03, F04) in 26 s | [pytest-nonfunctional.txt](pytest-nonfunctional.txt), [nfr-metrics.json](nfr-metrics.json) |
| Whole backend suite (regression) | `pytest -o addopts="" -q` | 154 passed, 1 skipped, 7 xfailed (was 102 passed, 1 skipped before) | none |
| Extension NFR (E1) | `node --test tests/nfr-extension.test.mjs` | **10/10 passed** | [node-nfr-extension.txt](node-nfr-extension.txt) |
| Whole extension suite (regression) | `node --test tests/*.test.mjs` | 196 passed, 5 skipped, 0 failed (was 186 passed, 5 skipped) | none |
| Live runner (E2) | `python -m scripts.nfr_live_check --repeat 10 --concurrency 4 --soak-minutes 2 --soak-every-s 4 --sample-processes` | All 200; video job `done`; soak 30/30 | [live-nfr-stub-stack.md](live-nfr-stub-stack.md), [.json](live-nfr-stub-stack.json) |
| Extension e2e against E2 | `MML_E2E_URL=http://127.0.0.1:8000 MML_E2E_VIDEO=clip.mp4 node --test tests/e2e-server.test.mjs` | 4/5: the built-in PNG fixture is corrupt (**NFR-F05**) | [node-e2e-builtin-fixture.txt](node-e2e-builtin-fixture.txt) |
| Same, with `MML_E2E_IMAGE=../assets/provider-test-image.png` | | **5/5 passed** | [node-e2e-valid-png.txt](node-e2e-valid-png.txt) |

## Key measurements (from `nfr-metrics.json`)

| Measurement | Value |
| --- | --- |
| `GET /health` p50 / p95 | 4.4 / 6.2 ms (n=200) |
| `POST /analyze/image` 512×512, stub, p50 / p95 | 30.2 / 32.4 ms (n=30) |
| `POST /analyze/audio` 30 s WAV, stub, p50 / p95 | 74.1 / 95.4 ms (n=15) |
| 9.7 MB PNG accepted / 12 MB PNG refused (413) | 141 ms / 41.6 ms |
| `GET /jobs/{id}` p95 | 9.9 ms |
| 100 sequential image analyses | 100/100 HTTP 200, 0 files left |
| 5 sequential video jobs | 5/5 done |
| Concurrent `/ready` (16 threads, 200 calls) | **82 spurious 503** (storage=false): NFR-F04 |
| API import footprint | no torch/transformers/librosa/cv2; 251 MB RSS |
| Heap growth over 60 analyses | +50 KB |
| Open file descriptors over 100 uploads | 13 → 13 |
| Live stack (E2) image p50 / p95 | 39.4 / 167.1 ms (first request warm-up) |
| Live stack concurrent burst ×4 | 4/4 200, p50 248 ms |
| Live stack soak, 2 min | 30/30 OK, p50 46.3 → 44.2 ms (no drift) |
| Peak RSS (stub, no models): worker / API / Redis | 115 / 137 / 8 MB |

Absolute numbers depend on this sandbox. Their purpose is a reproducible baseline and evidence that the checks run.
