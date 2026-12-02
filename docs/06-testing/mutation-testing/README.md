# Mutation testing — Mad-Eye Moody Lens

Mutation testing checks the tests by temporarily making small faults in application code. A mutant is **killed** when a previously passing test fails. A **survivor** can indicate a real gap, an equivalent change, or low-value error-message/logging changes. **Not covered** is a tool-reported absence of applicable execution.

Example: replacing `key in settings.api_keys` with `key not in settings.api_keys` can grant the authenticated rate-limit allowance to an invalid key. The new test checks valid and invalid keys, rather than just executing this line.

## Snapshot and method

The baseline used commit `1473604952a9f5e39b3b81560503111f5fb8e613`. Ordinary-suite compatibility was checked separately on `281d4e3689a764bf3b8a632ab2689410ccaec68e`. The mutation configurations in this branch use the existing test suites. The historical follow-up measurements used 19 additional tests from the study and require those tests to reproduce.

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

## Tools and environment

Debian GNU/Linux 13.7, Linux 6.18.64 x86_64; Python 3.12.14 with fork; pytest 9.2.0; Node 24.22.3; npm 11.19.1; mutmut 3.9.0; StrykerJS core and TAP runner 10.1.1. Existing ffmpeg was available. No torch, torchvision, transformers, librosa, OpenCV or model weights were installed.

Frontend tests directly import `.ts`. Node 24's native TypeScript loader strips erasable types; both ordinary tests and Stryker dry runs succeeded with it. This is runtime loading, not application type-checking. Reproduce with the recorded Node version.

## Reproduction

[Commands and dependency setup](commands.md) cover the baseline mutation batches.

## Results and interpretation

Read `baseline-results.md`, `survivor-triage.md`, `survivor-ledger.csv`, and `final-results.md`. The ledger records every baseline survivor/not-covered mutant, exact change and final status; new final survivors are included too.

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
