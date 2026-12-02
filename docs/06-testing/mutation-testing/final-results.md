# Final results

Historical mutation measurements from `1473604952a9f5e39b3b81560503111f5fb8e613`. See [snapshot and validation](README.md#snapshot-and-method).

Production implementation files are unchanged. Six new test files add 19 test cases: nine Python, seven extension, three frontend. The frontend package test script registers the new file. The same files/operators were mutated before and after; the final measurements follow iterative assertion refinement.

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| FastAPI/Celery backend | 111 | 0 | 1 |
| Extension backend | 180 | 0 | 5 |
| Separate extension provider suite | 13 | 0 | 0 |
| Frontend logic | 127 | 0 | 0 |
| Telegram | 37 | 0 | 0 |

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

G includes ignored mutants. Python uses conservative K/G; Stryker's score includes its timeout detections, shown separately in T. Do not describe a timeout as an assertion kill. Equivalent and low-value survivors have not been subtracted from the denominator. The JSON evidence records exact raw statuses and the CSV ledger records triage separately.

Every new test has a saved individual witness: original code exits zero and the exact mutant exits one. Replays occur in an isolated copy and restore the source. The witness ledger also records each test file's SHA-256 and rejects syntax-error attempts as kill evidence. Setup failures, preliminary wrong-column replays and all intermediate runs are preserved, not counted as final successes.

## Comments/documentation that disagree with behavior

- Audio engine header describes clean speech at p_bonafide>=0.90; implementation clears history after three clean windows at >=0.85.
- Its header describes Rule A using probability alone; code also requires CM score<-0.3.
- Its Rule D header describes four uncertain windows; implementation also accepts three uncertain plus one synthetic window.
- `sha256.service.ts` calls its progress phase chunk-oriented, but the loop reports/yields before a single full-file arrayBuffer read. It is not streaming hashing and the progress phase is not measured hashing progress.
- Duplicate comparison calls upload.file.read() without a bound before checking its per-file/total limits. The main upload path streams with a cap; the duplicate route does not share that memory-protection behavior.
- check_label_map checks that both fake/real labels exist. It cannot prove that a model's actual logit indices have not been semantically inverted; comments claiming that no inverted model can silently flip results overstate the check.
- ZeroTrue URL handling rejects known pending/failed/unexpected nonempty statuses but accepts envelopes with no status. The residual malformed-response mutants are listed as real gaps rather than forcing a test to endorse unspecified success semantics.

## Deliberate limits

See survivor-triage.md for all residual real gaps and survivor-changes.md for every exact change. Scope is 14 files, not the whole system. JavaScript StringLiteral mutations were excluded from the beginning, so identifiers/endpoint strings are a known blind spot. No models, live ZeroTrue requests, full browser UI, migrations or vendor implementations were mutated. Synthetic reported-size file adapters exercise byte limits without allocating gigabytes. Slow/infinite loops may be detected only by timeout. 100% is not a meaningful universal target, and these tests do not certify production security or model correctness.

## Newer main compatibility

During the study, main advanced to `281d4e3689a764bf3b8a632ab2689410ccaec68e` through UI redesign merges. Git comparison confirms that none of the 14 mutation targets or 44 existing test files changed. The ordinary extension and frontend baseline suites on that newer checkout passed 173 and 124 tests respectively. The mutation-score table remains explicitly tied to the original measured snapshot.
