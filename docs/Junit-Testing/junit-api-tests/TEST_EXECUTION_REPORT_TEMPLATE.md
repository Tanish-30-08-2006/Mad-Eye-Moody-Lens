# Test Execution Report - Mad Eye Moody Lens

## Run metadata

| Field | Value |
|---|---|
| Repository | `Tanish-30-08-2006/Mad-Eye-Moody-Lens` |
| Branch | `main` / `__________` |
| Commit SHA | `__________` |
| Execution date/time | `__________` |
| Tester | `__________` |
| OS | `__________` |
| Java version | `__________` |
| Maven version | `__________` |
| Docker version | `__________` |
| API base URL | `http://127.0.0.1:8000` |
| Detector mode | `stub` / `real` (JUnit acceptance run should use `stub`) |

## Execution summary

| Metric | Result |
|---|---:|
| Tests discovered | `_____` |
| Tests started | `_____` |
| Passed | `_____` |
| Failed | `_____` |
| Errors | `_____` |
| Skipped | `_____` |
| Duration | `_____` |

## Test case results

| Test ID | JUnit class / method | Expected result | Actual result | Status | Evidence / failure reference |
|---|---|---|---|---|---|
| API-001 | `HealthAndModelsApiTest.healthEndpointReturnsOk` | HTTP 200 + headers | | | |
| API-002 | `HealthAndModelsApiTest.readinessEndpointReturnsReady` | HTTP 200 | | | |
| API-003 | `HealthAndModelsApiTest.modelCatalogueContainsFourMediaKeys` | HTTP 200 + 4 keys | | | |
| API-004 | `ImageAndAudioApiTest.validImageReturnsAnalysis` | HTTP 200 | | | |
| API-005 | `ImageAndAudioApiTest.invalidImageIsRejected` | HTTP 415 | | | |
| API-006 | `ImageAndAudioApiTest.validAudioReturnsAnalysis` | HTTP 200 | | | |
| API-007 | `ImageAndAudioApiTest.audioEndpointRejectsImageBytes` | HTTP 415 | | | |
| API-008 | `VideoAndJobsApiTest.videoSubmissionCreatesPollableJob` | HTTP 202 then done | | | |
| API-009 | `VideoAndJobsApiTest.unknownJobReturnsNotFound` | HTTP 404 | | | |
| API-010 | `DuplicateAndAuthApiTest.exactDuplicateImagesAreGrouped` | HTTP 200 + exact group | | | |
| API-011 | `DuplicateAndAuthApiTest.duplicateComparisonRejectsSingleImage` | HTTP 400 | | | |
| API-012 | `DuplicateAndAuthApiTest.anonymousUserGetsPublicContext` | HTTP 200 + public context | | | |
| API-013 | `DuplicateAndAuthApiTest.journalistEndpointRequiresAuthentication` | HTTP 401 | | | |
| API-014 | `DuplicateAndAuthApiTest.privilegedSelfRegistrationIsRejected` | HTTP 403 | | | |

## Defects and observations

| ID | Description | Severity | Reproduction | Status |
|---|---|---|---|---|
| | | | | |

## Evidence collected

- `target/surefire-reports/` (XML and text)
- Console output (attach or paste summary)
- Docker service status/logs (if relevant)
- Any skipped-test explanation

## Optional mutation-testing record

| Field | Value |
|---|---|
| Tool(s) and version(s) | `__________` |
| Exact source commit SHA | `__________` |
| Mutated target files | `__________` |
| Generated / ignored / killed / survived / not covered / timed out | `__________` |
| HTML/JSON report locations | `__________` |
| Survivor triage reference | `__________` |

Mutation results are separate from JUnit execution counts and source coverage. Do not reuse historical figures from `docs/06-testing/mutation-testing/` as results for this run.

## Sign-off

| Role | Name | Date | Signature / approval |
|---|---|---|---|
| Tester | | | |
| Reviewer | | | |
