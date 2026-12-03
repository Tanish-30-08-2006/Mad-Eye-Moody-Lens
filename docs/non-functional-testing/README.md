# Non-Functional Testing: Mad-Eye Moody Lens

This folder holds the non-functional test plan, test cases, procedures, findings and execution results for the backend API and workers (`functional-ui-models-backend/`) and the Chrome extension (`Browser_Extension/`).

| Document | Contents |
| --- | --- |
| [test-cases.md](test-cases.md) | Every test case with ID, requirement, measurement and status (Passed / Failed / Blocked / Not tested / Planned) |
| [findings.md](findings.md) | Defects found (NFR-F01 to F05) with evidence, impact and proposed fixes, plus observations |
| [macos-manual-procedures.md](macos-manual-procedures.md) | Step-by-step procedures for the MacBook: live real-model run, Chrome extension, compatibility, accessibility; the tester's earlier progress |
| [results/](results/) | Raw outputs and reports of actual runs, one folder per run |

## 1. Scope and approach

The project's architecture decides what can be tested, and where:

- **The API process never runs a model.** Its non-functional behaviour can therefore be tested exactly with stub detectors: latency of validation and queueing, error contract, security headers, privacy, recovery. These tests are **automated** and run in CI.
- **Inference cost depends on the laptop and the real weights.** Response time with real models, peak memory and soak stability are measured by a **live runner** against a running stack. The tester runs it on the MacBook.
- **The extension's UI and browser behaviour** (site permissions, side panel, tab capture, other browsers) need a person in front of Chrome. These are **manual** procedures with recorded evidence.

| Category | Automated (CI) | Live runner | Manual |
| --- | --- | --- | --- |
| Performance / response time | NFR-PERF-01..07, NFR-EXT-PERF-01..02 | NFR-LIVE-02..04 | NFR-MAN-03, 04 |
| Reliability / stability / recovery | NFR-REL-01..11, NFR-EXT-REL-01..02 | NFR-LIVE-05, 06 | NFR-MAN-05..07 |
| Security and privacy | NFR-SEC-01..09, NFR-PRIV-01..04, NFR-EXT-SEC-01..04 | none | NFR-MAN-08 |
| Error handling | NFR-ERR-01..05, NFR-EXT-ERR-01 | none | NFR-MAN-05 |
| Resource consumption | NFR-RES-01..04, NFR-EXT-RES-01 | NFR-LIVE-07 | NFR-MAN-15 |
| Scalability | NFR-SCAL-01..03 | NFR-LIVE-05 | none |
| Maintainability / testability | NFR-MAINT-01..04 | none | none |
| Compatibility | NFR-EXT-SEC-01 (MV3 manifest) | NFR-LIVE-08 (extension to API) | NFR-MAN-09..12 |
| Usability / accessibility | NFR-ERR-02 (message quality) | none | NFR-MAN-13, 14 (+ `docs/gui-testing`) |

**Not duplicated here:**
- The JMeter test of the *deployed* site (Vercel + Render) on the unmerged branch `dev-jmeter-testing`.
- GUI test cases in `docs/gui-testing/`.
- Detector accuracy, which is measured by `scripts/benchmark.py`.

This plan covers the local laptop deployment, the code-level guarantees, and the extension.

## 2. How to run

```bash
# Backend: 59 pytest items (52 pass + 7 expected failures documenting open findings), about 30 s, stub detectors
cd functional-ui-models-backend/backend
pytest -m nfr -o addopts="" -v -rxX
MML_NFR_RESULTS=/tmp/nfr-metrics.json pytest -m nfr -o addopts="" -q   # also writes the measurements

# Extension: 10 tests, under 1 s
cd Browser_Extension/backend && node --test tests/nfr-extension.test.mjs

# Live stack (real or stub models must be running; see macos-manual-procedures.md §3)
cd functional-ui-models-backend/backend
python -m scripts.nfr_live_check --base-url http://127.0.0.1:8000 --sample-processes --out-dir nfr-results
```

The backend tests live in `tests/nonfunctional/` and reuse the stub harness from `tests/conftest.py`. They are part of the normal `pytest` run, so CI checks them on every push. The `nfr` marker is added automatically, so `pytest -m nfr` selects only them.

**Expected failures:** a test marked `xfail(strict=True)` asserts the *required* behaviour of an open finding. It keeps CI green today and fails loudly once the code is fixed, so the marker gets removed. See [findings.md](findings.md).

## 3. Current status (2026-12-02)

| Group | Passed | Failed | Blocked | Not tested | Planned |
| --- | --- | --- | --- | --- | --- |
| Backend automated (47 requirements) | 43 | 4 | 0 | 0 | 0 |
| Extension automated (10) | 10 | 0 | 0 | 0 | 0 |
| Live stack, Linux stub (8) | 8 | 0 | 0 | 0 | 0 |
| Live stack, MacBook real models (8) | 0 | 0 | 0 | 0 | 8 |
| Manual macOS (15) | 2 (tester-reported) | 0 | 1 | 3 | 9 |

The automated and stub-stack results come from a Linux sandbox (x86_64, 2 vCPU, Python 3.13, Node 22). They show how the code behaves, not how fast the MacBook is. The real-model response times and memory figures are **pending** the MacBook run.

## 4. Files added for this work

```
functional-ui-models-backend/backend/tests/nonfunctional/   pytest suite (5 test modules + harness)
functional-ui-models-backend/backend/scripts/nfr_live_check.py   live-stack runner
Browser_Extension/backend/tests/nfr-extension.test.mjs      extension NFR tests
docs/non-functional-testing/                                this documentation and results
```

No application code was changed. No dependency was added: the tests use `pytest`, `fakeredis`, `httpx`, NumPy, Pillow and soundfile, which are already in `requirements*.txt`. The live runner's process sampling uses `psutil` only if it is installed and skips itself otherwise.
