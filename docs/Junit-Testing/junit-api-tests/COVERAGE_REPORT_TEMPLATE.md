# Code Coverage Report - Mad Eye Moody Lens

> Important: report each language/tool separately. JUnit/Surefire test counts are not Python line coverage. JaCoCo does not measure FastAPI Python source. Do not calculate a blended percentage across Python and JavaScript.

## Run metadata

| Field | Value |
|---|---|
| Branch / commit SHA | `__________` |
| Date | `__________` |
| Python / Node versions | `__________` |
| Java / Maven versions | `__________` |
| Detector mode | `stub` for integration tests |
| Environment | Local / CI |

## Coverage by component

| Component | Coverage tool | Source scope | Line / statement coverage | Branch coverage | Functions | Report path |
|---|---|---|---:|---:|---:|---|
| FastAPI backend | pytest-cov / Coverage.py | `functional-ui-models-backend/backend/app` | `____%` | `____%` | N/A | `backend-html/index.html` |
| React/Vite TypeScript utilities | c8 / V8 | `frontend/src` `.ts`/`.js` files included by `--all`; `.tsx` UI components excluded | `____%` | `____%` | `____%` | `frontend-js/index.html` |
| Browser extension backend | c8 / V8 | `Browser_Extension/backend` `.js`/`.mjs`/`.cjs` application files; `tests/**` excluded and unvisited source included | `____%` | `____%` | `____%` | `browser-extension-js/index.html` |
| Telegram bot | pytest-cov / Coverage.py | `telegram-bot/mml_bot` | `____%` | `____%` | N/A | `telegram-html/index.html` |
| JUnit API integration suite | Maven Surefire | 14 API test methods; execution outcomes only, not application source coverage | N/A | N/A | N/A | `target/surefire-reports/` |

The JUnit API module contains test-client code, not Java production code. Do not report JaCoCo coverage as application coverage; record JUnit method outcomes from Surefire. The frontend c8 figures include all `.ts`/`.js` files under `src` in the selected scope, including unvisited files at 0%, but exclude the 71 `.tsx` React component files. They do not represent full React component/browser UI coverage. The current `npm test` suite is Node-based and primarily exercises utility modules. A browser/component test setup (for example Vitest + React Testing Library or Playwright) is required to claim React UI interaction coverage. The extension DOM contract checker validates selected IDs, roles, data hooks and selectors; it is not line coverage for HTML/CSS.

## Backend summary

| Metric | Value |
|---|---:|
| Executable statements | `_____` |
| Executed statements | `_____` |
| Missed statements | `_____` |
| Executed branches | `_____` |
| Total branches | `_____` |
| Line coverage | `_____%` |
| Branch coverage | `_____%` |

## Optional mutation-testing quality assessment (separate metric)

| Field | Result |
|---|---|
| Source commit SHA | `__________` |
| Tool(s) / version(s) | `__________` |
| Mutated source scope | `__________` |
| Generated / ignored mutants | `__________` |
| Killed / survived / not covered / timed out | `__________` |
| Mutation score and formula used | `__________` |
| Survivor triage / report links | `__________` |

The repository's committed mutation-testing study is bounded to 14 selected source files and records historical results from older commits. Do not paste those historical scores as fresh measurements for this coverage run. Mutation score is not line/branch coverage and must not be included in the coverage percentages above.

## Coverage interpretation

Coverage shows which source lines and control-flow branches were executed by the selected tests. It does not prove that assertions are correct, that all requirements are satisfied, or that a deepfake detector is accurate. Detector accuracy must be reported separately using a labelled benchmark dataset and suitable classification metrics (e.g., precision, recall, F1 and ROC-AUC).

## Uncovered high-risk areas and follow-up work

| File / area | Uncovered path | Risk | Proposed test |
|---|---|---|---|
| | | | |

## Attachments

- Pytest terminal output and `backend-coverage.xml`
- Coverage.py HTML report
- Frontend and extension c8 HTML reports
- Telegram bot coverage report
- JUnit Surefire XML/text report
- Git commit and runtime environment metadata
