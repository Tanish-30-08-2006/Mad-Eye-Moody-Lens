# Mutation testing — Mad-Eye Moody Lens

Mutation testing checks the tests by temporarily making small faults in application code. A mutant is **killed** when a previously passing test fails. A **survivor** can indicate a real gap, an equivalent change, or low-value error-message/logging changes. **Not covered** is a tool-reported absence of applicable execution.

Example: replacing `key in settings.api_keys` with `key not in settings.api_keys` can grant the authenticated rate-limit allowance to an invalid key. The new test checks valid and invalid keys, rather than just executing this line.

## Snapshot and method

Fresh `main` clone: `1473604952a9f5e39b3b81560503111f5fb8e613`. Root `CLAUDE.md` was read first. The folder inventory, all 44 existing test files and the last ten commits are in the evidence. Results apply to this frozen snapshot, not future merges.

Run existing suites; measure baseline mutations before adding tests; triage survivors; add tests; measure the same mutation targets again. Independently replay an undetected mutant for each new test. Application implementation files are unchanged. The measurements and witness replays were recorded before branch publication.

### Branch validation

The contribution is based on `281d4e3689a764bf3b8a632ab2689410ccaec68e`, the commit used for the delivery's separate ordinary-suite compatibility check. Comparing it with the measured snapshot found no changes to the 14 mutation targets, the selected mutation tests, or their relevant runtime dependencies. The existing ordinary test files, test commands, and relevant dependency manifests and lockfiles also match the measured snapshot. Integration preserved all existing frontend test registrations and appended the new forensic regression test.

The mutation batches were not rerun during integration. All scores in this folder are historical, including the comparison between the baseline and the added regression tests. The four malformed or missing-status ZeroTrue cases remain [deferred](survivor-triage.md).

The ordinary suites were rerun on the integrated branch on Windows using Python 3.13.7 and Node 24.12.0. The Python suites used the supplied lightweight dependency list, FFmpeg and FFprobe. The backend used stub detectors.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Backend pytest | 111 | 0 | 1 |
| Extension backend npm test | 180 | 0 | 5 |
| Standalone extension provider tests | 13 | 0 | 0 |
| Frontend npm test | 127 | 0 | 0 |
| Telegram pytest | 37 | 0 | 0 |

The backend skipped the real face-model module because Torch was intentionally omitted. The extension skipped five live API tests because `MML_E2E_URL` was unset. An initial Telegram run without FFprobe failed the host API audio test. The recorded clean run used FFmpeg and FFprobe on `PATH`.

## Scope

Python targets, relative to `functional-ui-models-backend/backend/`:

- `app/services/verdict.py`
- `app/detectors/base.py` (lightweight interface methods too, not real model implementations)
- `app/core/uploads.py`
- `app/core/ratelimit.py`
- `app/core/errors.py`
- `app/services/duplicate_detector.py`

JavaScript/TypeScript targets, relative to repository root:

- `Browser_Extension/backend/audio/audio-risk-engine.js`
- `Browser_Extension/backend/audio/zerotrue-client.js`
- `Browser_Extension/backend/providers/provider-engine.js`
- `Browser_Extension/frontend/provenance/provenance-core.js`
- `functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts`
- `functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts`
- `functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts`
- `functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/services/sha256.service.ts`

Decision boundaries, label orientation, upload limits, client identity and provider validation have the highest consequence if wrong. Second-priority targets sample provenance and forensic logic. The 1,005-line signature detection service, other signature validators, provenance byte/metadata parsers and other hashing utilities were not mutated: this is a bounded study, not an application-wide score. Their existing suites were still run.

Vendored `vendor/c2pa` code is copied unchanged for its integrity tests but never mutated. Migrations, React components, real model loading, Grad-CAM and model/media internals need different integration/model/UI checks and are excluded from this unit-logic study. Telegram implementation was not mutated; its tests establish a regression baseline.

## Where the regression tests live

The extension uses one test file per subsystem so each Stryker batch can select the relevant tests. All four files run together with `npm test` from `Browser_Extension/backend`. That directory is the extension's Node test entry point. It also runs the provenance tests, whose implementation lives under `Browser_Extension/frontend/provenance`.

| Extension test file | What it checks |
| --- | --- |
| [Audio risk](../../../Browser_Extension/backend/tests/audio-risk-mutation.test.mjs) | Risk thresholds, observation history, pause, and recovery. |
| [Provenance](../../../Browser_Extension/backend/tests/provenance-mutation.test.mjs) | Signature and file-binding evidence, unsigned hints, and bounded diagnostic output. |
| [Custom providers](../../../Browser_Extension/backend/tests/provider-mutation.test.mjs) | Credential and header rules, response mappings, Boolean precedence, and confidence bounds. |
| [ZeroTrue audio](../../../Browser_Extension/backend/tests/zerotrue-mutation.test.mjs) | WAV encoding and sample bounds, request validation, incomplete scans, and response normalization. Four malformed or missing-status cases remain deferred. |

The [Python backend tests](../../../functional-ui-models-backend/backend/tests/test_mutation_gaps.py) cover verdict aggregation, detector labels, uploads, error handling, rate limits, and duplicate detection. The [web frontend tests](../../../functional-ui-models-backend/frontend/tests/forensic-mutation.test.mjs) cover MIME matching, hex reads and searches, and SHA-256 hashing.

See the [commands](commands.md) for every suite, the [results table](results-table.md) for historical counts, and the [survivor triage](survivor-triage.md) for the deferred cases.

## Tools and environment

Debian GNU/Linux 13.7, Linux 6.18.64 x86_64; Python 3.12.14 with fork; pytest 9.2.0; Node 24.22.3; npm 11.19.1; mutmut 3.9.0; StrykerJS core and TAP runner 10.1.1. Existing ffmpeg was available. No torch, torchvision, transformers, librosa, OpenCV or model weights were installed.

Frontend tests directly import `.ts`. Node 24's native TypeScript loader strips erasable types; both ordinary tests and Stryker dry runs succeeded with it. This is runtime loading, not application type-checking. Reproduce with the recorded Node version.

## Run

Install the supplied `python-freeze.txt` into a Python 3.12 virtualenv. In a sibling tools directory, install the exact Stryker versions and create an ignored root symlink:

```bash
# Parent of the repository
npm install --prefix mutation-tools --no-audit --no-fund @stryker-mutator/core@10.1.1 @stryker-mutator/tap-runner@10.1.1
# Repository root
ln -s ../mutation-tools/node_modules node_modules
# Backend
cd functional-ui-models-backend/backend
/path/to/venv/bin/python -m pytest
/path/to/venv/bin/mutmut run --max-children 4
/path/to/venv/bin/mutmut results --all
cd ../..
../mutation-tools/node_modules/.bin/stryker run stryker.audio.config.json
../mutation-tools/node_modules/.bin/stryker run stryker.provider.config.json --concurrency 2
../mutation-tools/node_modules/.bin/stryker run stryker.provenance.config.json --concurrency 2
../mutation-tools/node_modules/.bin/stryker run stryker.forensic.config.json --concurrency 2
```

Use the four batches to reproduce the reported test selections. Root `stryker.config.json` combines all targets and all JavaScript tests for future broader runs; that combined configuration was not the measured batch configuration. TAP counts test files as tests, whereas Node reports individual test cases.

Python's `[tool.mutmut]` section copies `app/`, restricts `only_mutate` to six files, selects `tests/`, and copies support files using `also_copy`.

Stryker uses `testRunner: "tap"`, `coverageAnalysis: "off"`. Its TAP plugin still emits `NoCoverage` from its available execution information; that status is not line coverage. `StringLiteral` mutations were excluded from the start. This excludes meaningful wire strings/labels as well as messages, so the JavaScript score does not assess string mutations. No further survivor exclusions were added to raise the score. `disableTypeChecks: false` prevents automatic comments changing copied vendor files and breaking their hashes. The explicit `files` option works in 10.1.1 but emits a deprecation warning.

For a before measurement, use the pinned commit with configurations but without the six new test files. For a fresh after measurement, preserve the baseline report, move the generated Python `mutants/` cache aside, then rerun on the supplied tests. Do not compare different file or operator selections.

## Results and interpretation

Read `baseline-results.md`, `survivor-triage.md`, `survivor-ledger.csv`, and `final-results.md`. The ledger records every baseline survivor/not-covered mutant, exact change and final status; new final survivors are included too. Raw reports/logs are in the delivery evidence.

Generated counts include ignored mutants. Python's conservative score is `100 * killed / generated`; timeouts are separate. Stryker's own score is `100 * (killed + timeout) / (generated - ignored - compileErrors - runtimeErrors)`. Timeouts are never presented as assertion kills. Equivalent survivors remain in the denominator. Different tools/operators are not directly comparable. Mutmut 3 mutates function bodies, so module-level constants such as token/format sets are not independently mutated by this run.

Google's published system mutates changed code in review, filters unhelpful mutants and selects operators using historical usefulness. Facebook/Meta's Mutation Monkey study learned error-inducing patterns from real fixes. PIT is a common Java/JVM tool; Stryker covers JS/TS and other platforms; mutmut covers Python.

- https://research.google/pubs/practical-mutation-testing-at-scale-a-view-from-google/
- https://arxiv.org/abs/2010.13464
- https://pitest.org/
- https://stryker-mutator.io/docs/stryker-js/tap-runner/
- https://mutmut.readthedocs.io/en/latest/
- https://nodejs.org/api/typescript.html

Mutation runs are slower than normal tests. Equivalent mutants and timeouts require judgment. Remaining real gaps are explicitly labelled, not relabelled equivalent. Model accuracy, live APIs, real browser responsiveness and production security are not established by this study. A higher score demonstrates stronger assertions within this scope; 100% is not the goal or a safety certificate.

Keep `mutants/`, `.stryker-tmp/`, `reports/`, `node_modules/` and backup files out of Git. The new frontend package script registers its new test; there are no Stryker-only dependency changes to commit.
