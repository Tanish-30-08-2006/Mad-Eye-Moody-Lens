# Mad Eye Moody Lens - JUnit 5, Testing and Code Coverage Guide

**Repository:** `Tanish-30-08-2006/Mad-Eye-Moody-Lens`  
**Branch audited:** `main`  
**Audited commit:** `38313b684630a3529530770129ab1997e1aacf19`  
**Audit date:** 2 December 2026  
**Purpose:** implement JUnit 5 tests for the real application API, measure source coverage with the correct tools for each language, and prepare reproducible testing documents for academic evaluation.

---

## 1. Executive conclusion

The current `main` branch is a multi-language project. Its server-side application is primarily Python (FastAPI, Celery and PyTorch); its web interface is React/TypeScript/Vite; its browser extension is JavaScript/Chrome Manifest V3; and its Telegram bot is Python. The audited root tree contains no Java production module, `pom.xml`, or Gradle build.

Therefore, JUnit 5 cannot directly unit-test the internal Python or JavaScript functions. The recommended academic and engineering approach is:

1. Add a standalone Java 17 + Maven + JUnit 5 module at the repository root.
2. Use JUnit to send HTTP requests to the real FastAPI API and test request/response contracts, validation, authorization and asynchronous job behaviour.
3. Keep Pytest for Python unit/integration tests and use `pytest-cov` / Coverage.py for Python source line and branch coverage.
4. Use `c8` for JavaScript modules exercised by the existing Node test suites.
5. Keep separate coverage figures for Python and JavaScript. Do not claim a JUnit result is Python code coverage, and do not average different language percentages into one misleading number.

The JUnit module in this kit contains 14 integration test methods against actual `main`-branch endpoints and runs the backend with its existing deterministic stub detector mode. It validates API behaviour; it does not benchmark real model accuracy.

## 2. What changed since the previous audit

The previous kit was based on `ba0308d57e14cb9072c2eca95dbd33881e8e8f5d`. Current `main` is `38313b684630a3529530770129ab1997e1aacf19`, 11 commits ahead and zero behind that snapshot. The changes include the Chrome extension redesign and a new mutation-testing study.

The latest mutation-testing merge adds `docs/06-testing/mutation-testing/` and a `[tool.mutmut]` configuration in backend `pyproject.toml`. This does not modify the FastAPI routes tested by JUnit. The JUnit API test module remains aligned with the current API contract.

The existing study uses mutmut 3.9.0 on six Python targets and StrykerJS 10.1.1 on eight JavaScript/TypeScript targets. Its published baseline is historical (commit `1473604952a9f5e39b3b81560503111f5fb8e613`); its follow-up uses 19 additional tests that are not included as a reproducible test set in current main. Do not report those scores as current-commit results or mix mutation score with line/branch coverage. See `docs/06-testing/mutation-testing/README.md` for scope, commands and survivor triage.

The extension redesign also adds a DOM-contract checker. Run it from the repository root:

```powershell
node docs/redesign/extension/check-dom-contract.mjs
```

It validates selected DOM IDs, element tags, ARIA roles and data hooks. It is a structural regression check, not JUnit and not source coverage for HTML/CSS.

## 3. Repository structure and testing inventory

| Component | Main source technology | Existing tests | Existing runner |
|---|---|---|---|
| `functional-ui-models-backend/backend` | Python, FastAPI, Celery, SQLAlchemy, PyTorch | `test_api.py`, `test_auth.py`, `test_duplicate_detector.py`, `test_integration.py`, `test_real_face_model.py`, `test_security_remediation.py`, `test_units.py`, `test_zerotrue_audio.py` | Pytest |
| `functional-ui-models-backend/frontend` | React 18, TypeScript, Vite | 13 `.test.mjs` files covering comparison, duplicates, EXIF, external providers, forensic reports, file signatures, hashing, navigation and ZeroTrue audio | Node `node:test` |
| `Browser_Extension/backend` | JavaScript ES modules, Chrome extension service-worker logic | 20 `.test.mjs` files covering background, providers, media, provenance, video and ZeroTrue flows | Node `node:test` |
| `Browser_Extension/tests` | JavaScript CommonJS | `provider-engine.test.cjs` | Node `node:test` |
| `telegram-bot` | Python, python-telegram-bot, HTTPX | `test_units.py`, `test_against_host.py` | Pytest |
| `junit-api-tests` | Java 17 test client | Added by this kit | JUnit 5 / Maven |

The backend suite has 89 declared test functions across eight `test_*.py` files (excluding a fixture helper named `test_client`); parameterization expands the actual number of collected test cases. `test_real_face_model.py` is optional when Torch, Torchvision or OpenCV are unavailable; it uses randomly initialized EfficientNet weights to exercise the real loading/Grad-CAM path, not to measure detector accuracy.

### Existing test fixture design

`functional-ui-models-backend/backend/tests/conftest.py` configures the backend before app import with:

- `MML_ENV=test` and `MML_DETECTOR_BACKEND=stub`;
- a temporary SQLite database;
- fakeredis in place of a Redis service;
- temporary local upload storage;
- eager Celery task execution;
- generated PNG, WAV and optional FFmpeg MP4 fixtures.

This gives the existing Pytest suite fast, deterministic in-process tests without downloading production model checkpoints. It is separate from the Docker-based JUnit test stack, which tests the application over HTTP with real PostgreSQL, Redis and Celery services.

## 4. What the current CI does and does not do

At the audited commit, `.github/workflows/ci.yml` has these jobs:

| CI job | Current behaviour | Coverage/reporting gap |
|---|---|---|
| `backend-ci` | Installs Python 3.11 and backend dependencies; runs Ruff, Mypy, frontend contract parity and `pytest -v` | Does not install `pytest-cov` or publish a Coverage.py report |
| `frontend-ci` | Installs Node 20 dependencies and runs the production build | Does not execute the existing `npm test` command |
| `extension-ci` | Runs `npm test` in `Browser_Extension/backend` | Does not run the separate root `Browser_Extension/tests/provider-engine.test.cjs` or c8 coverage |
| `telegram-bot-ci` | Runs `pytest tests/test_units.py -v` | Does not run `test_against_host.py` or publish coverage |
| `docker-build-verify` | Builds the production backend image | Not a test coverage job |

There is currently no Java setup, Maven execution or JUnit job. The workflow push triggers list `main` and `tanish-dev`; PRs target `main`. If you expect push CI directly on another branch, add that branch to the workflow trigger or open a PR to `main`.

## 5. JUnit 5 design for the actual main-branch API

### 5.1 Why API integration testing is the correct JUnit target

The main application exposes a FastAPI REST interface under `/api/v1`. A separate Java process can call this API with Java's standard `HttpClient`, submit multipart uploads, and assert HTTP status, headers and JSON properties. The Python implementation remains unchanged.

The test architecture is:

```text
JUnit 5 / Maven (Java 17)
        |
        | HTTP requests + multipart files
        v
FastAPI API (:8000)
        |
        +--> PostgreSQL (test database)
        +--> Redis (broker/cache)
        +--> Celery fast worker
        +--> Celery video worker
                     |
                     v
             Stub detectors
        (deterministic, no model weights)
```

`GET /api/v1/ready` is not merely a process liveness check: it verifies database, storage, Redis and worker readiness. The Compose stack must start both workers before JUnit begins.

### 5.2 JUnit test plan

| ID | Test | Endpoint | Expected result |
|---|---|---|---|
| API-001 | Health response and security headers | `GET /health` | 200; `status=ok`; request ID and security headers |
| API-002 | Service readiness | `GET /ready` | 200 when infrastructure and workers are ready |
| API-003 | Model catalogue | `GET /models` | 200; image, face, audio and video keys |
| API-004 | Valid image analysis | `POST /analyze/image` | 200; structured image result |
| API-005 | Invalid image bytes | `POST /analyze/image` | 415; standard error body |
| API-006 | Valid WAV audio | `POST /analyze/audio` | 200; synthetic-speech score and segments |
| API-007 | PNG bytes submitted as WAV | `POST /analyze/audio` | 415 |
| API-008 | Video submission and polling | `POST /analyze/video`, then `GET /jobs/{job_id}` | 202; job reaches `done` |
| API-009 | Unknown job ID | `GET /jobs/{job_id}` | 404 |
| API-010 | Exact duplicate images | `POST /duplicate-detection/compare` | 200; exact duplicate group |
| API-011 | Single image in duplicate comparison | `POST /duplicate-detection/compare` | 400 |
| API-012 | Anonymous user profile | `GET /auth/me` | 200; public anonymous context |
| API-013 | Journalist route without token | `GET /auth/protected/journalist` | 401 |
| API-014 | Privileged government self-registration | `POST /auth/register` | 403 |

### 5.3 Where the module lives

Extract the supplied `junit-api-tests/` folder at the repository root:

```text
Mad-Eye-Moody-Lens/
├── functional-ui-models-backend/
├── Browser_Extension/
├── telegram-bot/
├── reference-models/
└── junit-api-tests/
    ├── pom.xml
    ├── docker-compose.junit.yml
    ├── src/test/java/com/madeye/tests/
    ├── scripts/
    ├── coverage/
    ├── TEST_PLAN.md
    ├── TEST_EXECUTION_REPORT_TEMPLATE.md
    └── COVERAGE_REPORT_TEMPLATE.md
```

### 5.4 Prerequisites

Install or verify:

- JDK 17 or newer;
- Maven 3.9 or newer;
- Docker Desktop with Compose v2, running;
- FFmpeg on the Windows host `PATH` (the Java test generates the MP4 locally before upload);
- Python 3.11 for backend test and coverage commands;
- Node.js 22.18+ (or 24.3+) and npm for the c8 12.0.0 coverage helper. The frontend test files import `.ts` modules directly; Node 22.18+ enables TypeScript type stripping by default. The repository CI currently uses Node 20 for its build and JavaScript-only extension test jobs.

Check in PowerShell:

```powershell
java -version
mvn -version
docker --version
docker compose version
ffmpeg -version
python --version
node --version
npm --version
```

### 5.5 Run JUnit end-to-end

From the repository root:

```powershell
.\junit-api-tests\scripts\run-junit.ps1
```

The helper script runs the stack under the dedicated Docker Compose project name `mml-junit`. This prevents it from attaching to or bringing down services started under the repository's normal Compose project.

The helper script:

1. Checks Java, Maven and Docker are available.
2. Creates `functional-ui-models-backend/.env` from `.env.example` only if it is missing.
3. Starts the production Compose topology with the test overlay.
4. Forces `MML_ENV=test`, `MML_DETECTOR_BACKEND=stub`, test-only JWT configuration, local storage and a larger test queue depth.
5. Publishes the API only on `127.0.0.1:8000`; database and Redis ports are bound to loopback for local inspection.
6. Waits for `/api/v1/ready` to return 200.
7. Runs `mvn clean test` with `api.baseUrl=http://127.0.0.1:8000`.
8. Stops test containers without removing persistent volumes unless `-KeepServices` was specified.

To leave services running for debugging:

```powershell
.\junit-api-tests\scripts\run-junit.ps1 -KeepServices
```

Stop them later:

```powershell
.\junit-api-tests\scripts\stop-junit.ps1
```

Manual Maven run, after the stack is ready:

```powershell
Set-Location junit-api-tests
mvn clean test
# or set another local API endpoint:
mvn clean test "-Dapi.baseUrl=http://127.0.0.1:8000"
Set-Location ..
```

### 5.6 JUnit output

Maven Surefire writes:

```text
junit-api-tests/target/surefire-reports/
    TEST-com.madeye.tests.HealthAndModelsApiTest.xml
    TEST-com.madeye.tests.ImageAndAudioApiTest.xml
    TEST-com.madeye.tests.VideoAndJobsApiTest.xml
    TEST-com.madeye.tests.DuplicateAndAuthApiTest.xml
```

Record tests discovered, started, passed, failed, errors, skipped, duration, and any skip/failure reasons. Save the XML and text reports with your submission.

### 5.7 If the JUnit run fails

Check service status:

```powershell
docker compose -p mml-junit -f functional-ui-models-backend/docker-compose.prod.yml -f junit-api-tests/docker-compose.junit.yml ps
```

Inspect logs:

```powershell
docker compose -p mml-junit -f functional-ui-models-backend/docker-compose.prod.yml -f junit-api-tests/docker-compose.junit.yml logs --tail=150 api worker-fast worker-video postgres redis migrate
```

Common causes:

- **`/ready` remains 503:** database migration has not completed, Redis is unavailable, or a worker has not published a heartbeat. Inspect `migrate`, `worker-fast` and `worker-video` logs.
- **Port already in use:** free ports 8000, 55432 and 56379 or change the loopback host-port mappings in `docker-compose.junit.yml`, then update the URL in `run-junit.ps1` and `api.baseUrl` in the Maven command.
- **Video test fails before HTTP request:** FFmpeg is missing from the Windows host `PATH`; the Java helper creates its MP4 locally.
- **Docker build fails:** ensure Docker Desktop is running and has enough disk space; the existing backend image installs CPU PyTorch and media dependencies.
- **Maven reports zero tests:** verify the project is run from `junit-api-tests` and that `pom.xml` and `src/test/java` were extracted correctly.

## 6. Python backend source coverage

### 6.1 What it measures

Use Coverage.py through `pytest-cov` to measure the actual Python package `app`. This is the authoritative backend source coverage measurement for the existing Pytest suite. It includes line/statement and branch coverage.

The backend test fixture runs FastAPI in-process using `TestClient`, stub detectors, SQLite, fakeredis, temporary file storage and eager Celery. This is separate from the Docker-based JUnit run. Do not label this as coverage generated by JUnit.

### 6.2 Set up the backend environment

From the repository root (PowerShell):

```powershell
cd functional-ui-models-backend
python -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1

# CPU PyTorch is installed separately by the project setup:
python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu

cd backend
python -m pip install -r requirements.txt -r requirements-dev.txt
python -m pip install pytest-cov
```

If you already have the backend virtual environment, activate that one instead of creating another. FFmpeg/ffprobe should be installed on `PATH` for generated video fixtures. The optional real face model tests require Torch, Torchvision and OpenCV; they use temporary randomly initialized weights rather than downloading the production model.

### 6.3 Run backend coverage

From `functional-ui-models-backend/backend`:

```powershell
New-Item -ItemType Directory -Force ..\..\junit-api-tests\reports\coverage | Out-Null

python -m pytest -v `
  --cov=app `
  --cov-branch `
  --cov-config=../../junit-api-tests/coverage/.coveragerc `
  --cov-report=term-missing `
  --cov-report=html:../../junit-api-tests/reports/coverage/backend-html `
  --cov-report=xml:../../junit-api-tests/reports/coverage/backend-coverage.xml `
  --cov-report=json:../../junit-api-tests/reports/coverage/backend-coverage.json
```

Or run the helper from the repository root after activating the backend virtual environment:

```powershell
.\junit-api-tests\scripts\run-python-coverage.ps1
```

Open the HTML report:

```text
junit-api-tests/reports/coverage/backend-html/index.html
```

The terminal output includes the percentage and missing line numbers. The XML and JSON reports are suitable for CI tooling and archiving.

### 6.4 Interpretation

- **Line/statement coverage** = executed executable statements / total measured executable statements × 100.
- **Branch coverage** = executed control-flow branch paths / total measured branch paths × 100.

High coverage does not prove the correctness of assertions, model quality or scientific validity. Inspect missed lines and test important alternate branches (invalid inputs, errors, auth, queue saturation, cancellation, cleanup, no-face and retention paths).

## 7. JavaScript coverage

### 7.1 Frontend Node tests

The Vite frontend currently has an `npm test` script using Node's built-in test runner. The test suite is primarily for utility modules (duplicates, EXIF, hashing, external providers, forensic reports, navigation and related logic). The c8 command uses `--all --src=src` so unvisited `.ts`/`.js` source files in that measured scope appear with zero coverage. It excludes the 71 `.tsx` React components: this is not a React component/browser UI test suite.

Run tests normally:

```powershell
cd functional-ui-models-backend/frontend
npm ci
npm test
npm run build
```

Run c8 coverage:

```powershell
npx --yes c8@12.0.0 `
  --all `
  --src=src `
  --extension=.js `
  --extension=.mjs `
  --extension=.ts `
  --reporter=text `
  --reporter=html `
  --reporter=lcov `
  --report-dir=../../junit-api-tests/reports/coverage/frontend-js `
  npm test
```

Open `junit-api-tests/reports/coverage/frontend-js/index.html`.

**Scope limitation:** this run includes `.ts`/`.js` files under `src`, including unvisited files at 0%, but excludes the 71 `.tsx` React component files. It therefore does not establish React component or real-browser interaction coverage for the full TypeScript/TSX interface. If your academic report needs UI coverage, add a dedicated browser/component suite (for example Vitest + React Testing Library or Playwright) and report that scope separately.

### 7.2 Browser extension backend tests

Run the current extension backend test script:

```powershell
cd Browser_Extension/backend
npm test
```

Run c8 coverage:

```powershell
npx --yes c8@12.0.0 `
  --all `
  --src=. `
  --extension=.js `
  --extension=.mjs `
  --extension=.cjs `
  --exclude=tests/** `
  --reporter=text `
  --reporter=html `
  --reporter=lcov `
  --report-dir=../../junit-api-tests/reports/coverage/browser-extension-js `
  npm test
```

The c8 command uses `--all --src=.` and excludes `tests/**`, so application `.js`/`.mjs` files not imported by tests appear with zero coverage. The `e2e-server.test.mjs` cases are skipped unless `MML_E2E_URL` is set. To run them, start the backend in stub mode and configure `MML_E2E_URL` (and `MML_E2E_VIDEO` for the video case) as described in that test file.

There is another test outside that package script:

```powershell
cd ..\..
node --test Browser_Extension/tests/provider-engine.test.cjs
```

The current GitHub Actions extension job runs `npm test` inside `Browser_Extension/backend`; it does not include the root `provider-engine.test.cjs` unless the workflow is extended.

### 7.3 Current extension redesign checks

From the repository root:

```powershell
node docs/redesign/extension/check-dom-contract.mjs
```

The current `docs/redesign/extension/REPORT.md` describes this structural DOM check and records the redesign's test and visual inspection results. It is useful regression evidence, but it is not branch/line coverage and does not replace live Chrome testing.

## 8. Telegram bot tests and coverage

The Telegram bot has `tests/test_units.py` and `tests/test_against_host.py`. The root CI job currently runs only `tests/test_units.py`. The host contract test requires the backend runtime/test dependencies (including fakeredis, SQLAlchemy, soundfile and Celery) and `ffprobe` on `PATH`. See `telegram-bot/TESTING.md` for its isolation requirements; in particular, run from a test checkout without `telegram-bot/.env` because host settings may read it during collection.

Install the bot test requirements and pytest-cov:

```powershell
cd telegram-bot
python -m pip install -r requirements.txt -r requirements-dev.txt
python -m pip install pytest-cov
```

Unit-test coverage for the bot package:

```powershell
python -m pytest tests/test_units.py -v `
  --cov=mml_bot `
  --cov-branch `
  --cov-report=term-missing `
  --cov-report=html:../junit-api-tests/reports/coverage/telegram-html `
  --cov-report=xml:../junit-api-tests/reports/coverage/telegram-coverage.xml
```

To include the host contract test, install the backend's runtime and test dependencies in the same environment, make sure `ffprobe` is available, and follow the isolated command/environment shown in `telegram-bot/TESTING.md`. Do not silently count a skipped `test_against_host.py` as a pass.

## 9. How to prepare your testing documents

Prepare two separate documents: a **Test Execution Report** and a **Code Coverage Report**. The provided templates are:

- `junit-api-tests/TEST_EXECUTION_REPORT_TEMPLATE.md`
- `junit-api-tests/COVERAGE_REPORT_TEMPLATE.md`

### 9.1 Test Execution Report structure

1. Project and repository details (branch, commit SHA, date, tester).
2. Objective and testing scope.
3. Environment (OS, Python, Node, Java, Maven, Docker, FFmpeg, API URL, stub mode).
4. Test strategy (JUnit API integration; Pytest; Node; manual/DOM checks).
5. Test plan and test-case IDs.
6. Execution summary: discovered, passed, failed, errors, skipped, duration.
7. Per-test expected versus actual results.
8. Defect/observation log with severity and reproduction steps.
9. Evidence list: Surefire XML, console output, Coverage.py/c8 reports, CI run URL.
10. Limitations and sign-off.

### 9.2 Code Coverage Report structure

1. Branch/commit SHA and tool versions.
2. Component coverage matrix with tool and measured source scope.
3. Python backend line and branch coverage.
4. JavaScript frontend/extension coverage and included files.
5. Telegram bot coverage.
6. Uncovered high-risk modules and proposed tests.
7. Explanation of exclusions and skipped tests.
8. Limitations and conclusion.

Do not fill in made-up percentages. Copy percentages from the generated HTML/terminal/XML reports after a completed run. Include the actual measured denominator and report scope. Keep JUnit test count separate from coverage percentages.

## 10. CI/CD improvements recommended

When the local commands are stable, update `.github/workflows/ci.yml` in a separate PR:

1. **Backend:** install `pytest-cov`, run Pytest with `--cov=app --cov-branch --cov-report=xml`, then upload the XML and HTML report as a GitHub Actions artifact.
2. **Frontend:** add `npm test` to `frontend-ci`; optionally run c8 and upload its HTML/LCOV outputs. At present CI only builds the Vite bundle.
3. **Browser extension:** add c8 to the existing `npm test` job; add `node --test Browser_Extension/tests/provider-engine.test.cjs` and `node docs/redesign/extension/check-dom-contract.mjs` as separate steps.
4. **Telegram:** keep unit tests on every PR; add a separate isolated host-contract test job with backend test dependencies and FFprobe.
5. **JUnit:** create a `junit-api-tests` job with `actions/setup-java`, Docker Compose stub stack, readiness wait, `mvn clean test`, an `if: always()` compose-down step and uploaded Surefire XML reports.
6. Ensure branch triggers include the branch you work on, or use a pull request targeting `main`. Current push triggers list `main` and `tanish-dev`.

Do not make coverage thresholds mandatory until a baseline has been measured and reviewed. Start by publishing reports; set `--cov-fail-under` or c8 thresholds only after agreeing a realistic threshold and excluding only justified generated/vendor files.

## 11. Evidence to retain for academic submission

Keep these outputs for the exact commit under test:

```text
junit-api-tests/target/surefire-reports/*.xml
junit-api-tests/target/surefire-reports/*.txt
junit-api-tests/reports/coverage/backend-html/index.html
junit-api-tests/reports/coverage/backend-coverage.xml
junit-api-tests/reports/coverage/frontend-js/index.html
junit-api-tests/reports/coverage/browser-extension-js/index.html
junit-api-tests/reports/coverage/telegram-html/index.html
```

Save the console summaries, skipped-test reasons, and GitHub Actions run URL as well. If you submit only screenshots, make sure they show the report title, source scope, totals and percentage, not only a green terminal line.

## 12. Final checklist

- [ ] `main` fetched and exact tested commit recorded.
- [ ] JUnit module extracted at repository root without overwriting production files.
- [ ] JDK, Maven, Docker and host FFmpeg verified.
- [ ] Docker stub stack is ready (`/api/v1/ready` returns 200).
- [ ] All JUnit test cases executed and Surefire reports saved.
- [ ] Existing backend Pytest suite executed under pytest-cov.
- [ ] Existing frontend Node tests executed; c8 report saved with scope caveat.
- [ ] Existing extension backend Node tests executed; c8 report saved.
- [ ] DOM contract checker run on the redesigned extension UI.
- [ ] Telegram unit tests and (where dependencies permit) host contract test executed.
- [ ] Actual percentages copied from the generated reports; no guessed numbers.
- [ ] Test Execution Report and Coverage Report completed for the same commit.
- [ ] Failures, skips, exclusions and limitations disclosed.

## 13. Repository and tool references

### Repository source files

- [Main README](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/README.md)
- [Backend routes](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/functional-ui-models-backend/backend/app/api/routes.py)
- [Authentication routes](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/functional-ui-models-backend/backend/app/api/auth_routes.py)
- [Backend Pytest fixtures](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/functional-ui-models-backend/backend/tests/conftest.py)
- [Backend API tests](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/functional-ui-models-backend/backend/tests/test_api.py)
- [Backend security tests](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/functional-ui-models-backend/backend/tests/test_security_remediation.py)
- [Current CI workflow](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/.github/workflows/ci.yml)
- [Extension redesign report](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/docs/redesign/extension/REPORT.md)
- [Telegram testing guide](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/telegram-bot/TESTING.md)

### Official testing-tool documentation

- JUnit 5 User Guide: https://docs.junit.org/5.12.2/user-guide/
- Maven Surefire JUnit Platform: https://maven.apache.org/surefire/maven-surefire-plugin/examples/junit-platform.html
- pytest-cov options and coverage reports: https://pytest-cov.readthedocs.io/en/stable/config.html
- Coverage.py: https://coverage.readthedocs.io/en/latest/
- Coverage.py branch configuration: https://coverage.readthedocs.io/en/latest/config.html
- c8 native V8 coverage and `--all` source inclusion: https://github.com/bcoe/c8
- Node.js native TypeScript type stripping: https://nodejs.org/api/typescript.html
