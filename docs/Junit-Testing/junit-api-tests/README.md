# Mad Eye Moody Lens - JUnit 5 API Integration Tests

**Audit target:** public repository `Tanish-30-08-2006/Mad-Eye-Moody-Lens`, branch `main`  
**Audited commit:** `38313b684630a3529530770129ab1997e1aacf19` (2 December 2026)  
**Test stack:** Java 17+ / Maven / JUnit Jupiter 5 / FastAPI HTTP API  
**Detector mode:** `MML_DETECTOR_BACKEND=stub`

## Why this is a separate Java module

The audited `main` branch has no Java production module. Its primary application code is Python (FastAPI, Celery and PyTorch), TypeScript/JavaScript (React/Vite and the Chrome extension), and Python (Telegram bot). JUnit therefore cannot directly unit-test the existing Python or JavaScript implementation classes.

This module is a genuine JUnit 5 black-box API integration test harness. It sends HTTP requests from Java to the real FastAPI service and checks the same endpoints the web application and clients use. It does not replace Pytest or Node.js tests.

## Repository location

Extract `junit-api-tests/` into the root of the existing repository:

```text
Mad-Eye-Moody-Lens/
├── .github/
├── Browser_Extension/
├── functional-ui-models-backend/
├── reference-models/
├── telegram-bot/
└── junit-api-tests/        # add this folder
```

Do not overwrite or move existing source folders.

## Prerequisites

- JDK 17 or newer
- Maven 3.9 or newer
- Docker Desktop with Docker Compose v2
- FFmpeg on the host `PATH` (JUnit creates a short MP4 fixture for the video API test)
- Node.js 22.18+ (or 24.3+) for c8 coverage; the frontend tests import `.ts` files directly
- Windows PowerShell 5.1 or PowerShell 7

Check before running:

```powershell
java -version
mvn -version
docker --version
ffmpeg -version
```

## Run JUnit tests on Windows

From the repository root:

```powershell
.\junit-api-tests\scripts\run-junit.ps1
```

The script:

1. Combines the repository's existing `functional-ui-models-backend/docker-compose.prod.yml` with the test-only overlay `junit-api-tests/docker-compose.junit.yml`, using the separate Compose project name `mml-junit` so it does not reuse the normal development/production Compose project.
2. Starts PostgreSQL, Redis, migrations, FastAPI, and both Celery workers.
3. Overrides the runtime to `MML_ENV=test` and `MML_DETECTOR_BACKEND=stub`.
4. Waits for `GET http://127.0.0.1:8000/api/v1/ready` to return 200.
5. Runs `mvn clean test`.
6. Stops the containers without deleting persistent Docker volumes, including partial containers if startup fails.

To leave the containers running for inspection:

```powershell
.\junit-api-tests\scripts\run-junit.ps1 -KeepServices
```

Stop them later:

```powershell
.\junit-api-tests\scripts\stop-junit.ps1
```

The test overlay binds API, PostgreSQL, and Redis ports to `127.0.0.1`. Its fixed JWT and mock-auth values are for local testing only. Never reuse them in production.

## Test classes and endpoint scope

| Class | Coverage | Actual API routes |
|---|---|---|
| `HealthAndModelsApiTest` | Liveness, readiness, request/security headers, model registry | `GET /api/v1/health`, `/ready`, `/models` |
| `ImageAndAudioApiTest` | Valid/invalid image and WAV uploads | `POST /api/v1/analyze/image`, `/analyze/audio` |
| `VideoAndJobsApiTest` | Async video submission, polling, missing job | `POST /api/v1/analyze/video`, `GET /api/v1/jobs/{job_id}` |
| `DuplicateAndAuthApiTest` | Exact duplicate grouping, input limit, anonymous profile, RBAC and privileged registration | `POST /api/v1/duplicate-detection/compare`, `/api/v1/auth/register`; `GET /api/v1/auth/me`, `/api/v1/auth/protected/journalist` |

The suite contains 14 JUnit test methods. It validates API behaviour, not image-detector accuracy. The stub detector provides deterministic responses and avoids pretrained model downloads.

## Run JUnit manually

With the API stack already running and ready:

```powershell
cd junit-api-tests
mvn clean test
```

Override the API base URL if necessary:

```powershell
mvn clean test "-Dapi.baseUrl=http://127.0.0.1:8000"
```

## JUnit reports

Maven Surefire writes XML and text reports to:

```text
junit-api-tests/target/surefire-reports/
```

Record the Maven summary (tests, failures, errors, skipped), the tested commit SHA, Java/Maven versions, API URL, stub mode, and any skipped test reason in the execution report. Do not invent test results before running the suite.

## Code coverage: important distinction

JUnit's Surefire report tells you whether API contract tests passed. It does **not** report Python source-code line or branch coverage. JaCoCo measures JVM bytecode and would measure only Java test-harness code, not the Python FastAPI backend.

Use the existing language-appropriate test runners for source coverage:

- Python backend: `pytest-cov` / Coverage.py (`app` source, line + branch coverage).
- Frontend Node test modules: `c8` around the existing `npm test` script. This reports JavaScript modules executed by those Node tests; it is not React component/browser coverage.
- Browser extension backend: `c8` around `Browser_Extension/backend`'s Node test script.
- Telegram bot: `pytest-cov` with `--cov=mml_bot`; the host-contract test requires the backend test dependencies and `ffprobe` as described in `telegram-bot/TESTING.md`.

Run the helper scripts from the repository root after setting up each project's normal dependencies:

```powershell
# Activate the Python virtual environment used for the backend first.
.\junit-api-tests\scripts\run-python-coverage.ps1

# Existing Vite frontend Node tests (not React/browser UI coverage).
.\junit-api-tests\scripts\run-javascript-coverage.ps1 -Project frontend

# Existing browser-extension backend Node tests.
.\junit-api-tests\scripts\run-javascript-coverage.ps1 -Project extension
```

Reports are written under `junit-api-tests/reports/coverage/`. The JavaScript helper downloads `c8@12.0.0` through `npx` if it is not cached. It uses `--all` with an explicit source root so unvisited source files in scope appear with 0% coverage. The frontend report includes `.ts`/`.js` under `src` but excludes `.tsx` React components; the extension report covers backend `.js`/`.mjs`/`.cjs` source and excludes the test folder.

For Telegram bot coverage, see `telegram-bot/TESTING.md` and use the separate `--cov=mml_bot` command in the main testing guide. Do not combine Python, JavaScript and Java percentages into one overall percentage: they have different measured source sets and test runners.

## Current main-branch update notes

Since the previous audit commit `ba0308d57e14cb9072c2eca95dbd33881e8e8f5d`, `main` advanced 11 commits to `38313b684630a3529530770129ab1997e1aacf19`. Those changes include the Chrome extension UI redesign (popup, side panel, options, theme, fonts and design notes), a DOM-contract checker/report, and the mutation-testing study/configuration. The FastAPI routes and existing test modules targeted by this JUnit suite were not changed in that comparison. The new DOM check can be run separately from the repository root:

```powershell
node docs/redesign/extension/check-dom-contract.mjs
```

This is a static DOM/selector contract check, not JUnit and not line coverage.

## Mutation testing already exists in current main

The current main branch includes a bounded mutation-testing study using mutmut 3.9.0 for six Python targets and StrykerJS 10.1.1 for eight JavaScript/TypeScript targets. Read `docs/06-testing/mutation-testing/README.md` for exact scope, commands, baseline, survivor triage and interpretation. This is separate from JUnit and line/branch coverage.

Important: the committed baseline metrics refer to an older commit (`1473604952a9f5e39b3b81560503111f5fb8e613`), and the documented follow-up used 19 additional tests that are not included as a reproducible test set in current main. Do not report those historical mutation scores as fresh measurements for the current commit. If you rerun the mutation suite, record the exact current source SHA, tool versions, target files and full survivor triage.

## Known repository-level CI gaps

At the audited commit, `.github/workflows/ci.yml`:

- Runs backend Pytest, lint, type checking and contract parity, but does not publish Coverage.py artifacts.
- Builds the frontend but does not execute the existing frontend `npm test` script.
- Runs `Browser_Extension/backend`'s Node tests, but does not include `Browser_Extension/tests/provider-engine.test.cjs` in that job.
- Runs `telegram-bot/tests/test_units.py`, but does not run the host-contract test by default.
- Has no Java/Maven/JUnit job.
- Does not currently execute the committed mutmut/Stryker mutation-testing configurations.
- Push triggers list `main` and `tanish-dev`; PR triggers target `main`.

See `../docs/STEP_BY_STEP_TESTING_AND_COVERAGE_GUIDE.md` for commands, coverage boundaries, the reporting templates and optional CI improvements.
