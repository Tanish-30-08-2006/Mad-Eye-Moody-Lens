# Baseline results

Historical mutation measurements from `1473604952a9f5e39b3b81560503111f5fb8e613`. See [snapshot and validation](README.md#snapshot-and-method).

Fresh main snapshot: `1473604952a9f5e39b3b81560503111f5fb8e613`. All measurements below were recorded before adding tests.

| Existing suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| FastAPI/Celery backend | 102 | 0 | 1 |
| Extension backend | 173 | 0 | 5 |
| Separate extension provider suite | 13 | 0 | 0 |
| React/TypeScript frontend logic | 124 | 0 | 0 |
| Telegram bot | 37 | 0 | 0 |

The Python skip is the optional real-model test module without torchvision. Extension skips are explicitly marked by its existing tests. Passing stub suites do not certify model accuracy. Telegram's proxy dependency and other incomplete-install attempts were corrected before this successful baseline.

G = generated including ignored; K = killed; S = survived; NC = not covered; T = timed out. The left-hand values in the following table are baseline measurements. Right-hand values are supplied for comparison; see final-results.md.

| File | G | Ignored | K before → after | S before → after | NC before → after | T before → after | Score before → after |
|---|---:|---:|---:|---:|---:|---:|---:|
| `Browser_Extension/backend/audio/audio-risk-engine.js` | 209 | 28 | 0 → 179 | 2 → 2 | 179 → 0 | 0 → 0 | 0.00% → 98.90% |
| `Browser_Extension/backend/audio/zerotrue-client.js` | 1023 | 217 | 281 → 681 | 273 → 114 | 251 → 10 | 1 → 1 | 34.99% → 84.62% |
| `Browser_Extension/backend/providers/provider-engine.js` | 433 | 97 | 178 → 331 | 116 → 5 | 42 → 0 | 0 → 0 | 52.98% → 98.51% |
| `Browser_Extension/frontend/provenance/provenance-core.js` | 196 | 66 | 84 → 128 | 42 → 2 | 4 → 0 | 0 → 0 | 64.62% → 98.46% |
| `functional-ui-models-backend/backend/app/core/errors.py` | 88 | 0 | 57 → 74 | 15 → 14 | 16 → 0 | 0 → 0 | 64.77% → 84.09% |
| `functional-ui-models-backend/backend/app/core/ratelimit.py` | 117 | 0 | 68 → 111 | 49 → 6 | 0 → 0 | 0 → 0 | 58.12% → 94.87% |
| `functional-ui-models-backend/backend/app/core/uploads.py` | 142 | 0 | 61 → 107 | 81 → 35 | 0 → 0 | 0 → 0 | 42.96% → 75.35% |
| `functional-ui-models-backend/backend/app/detectors/base.py` | 48 | 0 | 39 → 46 | 6 → 2 | 3 → 0 | 0 → 0 | 81.25% → 95.83% |
| `functional-ui-models-backend/backend/app/services/duplicate_detector.py` | 348 | 0 | 264 → 312 | 83 → 34 | 0 → 0 | 1 → 2 | 75.86% → 89.66% |
| `functional-ui-models-backend/backend/app/services/verdict.py` | 49 | 0 | 38 → 46 | 11 → 3 | 0 → 0 | 0 → 0 | 77.55% → 93.88% |
| `functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts` | 60 | 26 | 20 → 33 | 14 → 1 | 0 → 0 | 0 → 0 | 58.82% → 97.06% |
| `functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts` | 155 | 15 | 87 → 138 | 40 → 2 | 13 → 0 | 0 → 0 | 62.14% → 98.57% |
| `functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts` | 238 | 17 | 120 → 184 | 58 → 22 | 34 → 3 | 9 → 12 | 58.37% → 88.69% |
| `functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts` | 86 | 13 | 14 → 66 | 5 → 4 | 54 → 0 | 0 → 3 | 19.18% → 94.52% |

Python score = K/G. Stryker score = (K+T)/(G-Ignored), with no compile/runtime error mutants in these runs. Timeouts are separate from kills. The raw baseline includes 3,192 generated mutants, 479 ignored mutants, and 2,713 active mutants. No application-wide combined score is claimed.

Audio risk had no direct tests in this snapshot: its 0% result is an observed measurement, not an assumed carry-over from an older repository description.
