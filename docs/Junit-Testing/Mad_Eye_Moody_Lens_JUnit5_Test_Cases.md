# Mad Eye Moody Lens — JUnit 5 API Test Cases

**Execution date:** 2 December 2026  
**Test framework:** JUnit Jupiter 5.13.1  
**Build/reporting:** Maven Surefire 3.0.2  
**Runtime:** Java 22.0.1 on Windows 11  
**API base URL recorded by the test run:** `http://127.0.0.1:8000`

---

## 1. Execution Summary

The uploaded Maven Surefire text and XML reports record the following results:

| Test class | Test cases | Passed | Failures | Errors | Skipped | Elapsed |
|---|---:|---:|---:|---:|---:|---:|
| `HealthAndModelsApiTest` | 3 | 3 | 0 | 0 | 0 | 0.064 s |
| `ImageAndAudioApiTest` | 4 | 4 | 0 | 0 | 0 | 1.515 s |
| `DuplicateAndAuthApiTest` | 5 | 5 | 0 | 0 | 0 | 1.689 s |
| `VideoAndJobsApiTest` | 2 | 2 | 0 | 0 | 0 | 1.583 s |
| **Total** | **14** | **14** | **0** | **0** | **0** | **4.851 s*** |

\*Total elapsed time is the sum of the four class-level Surefire durations.

**Overall result: 14/14 passed.** No failures, errors, or skipped tests were recorded.

---

## 2. Test Cases by Test Class

The descriptions below summarize the behavior indicated by each test method name in the supplied Surefire XML reports. The reports do not contain the complete test implementation or assertion bodies.

### 2.1 `HealthAndModelsApiTest`

**Purpose:** Verify service health/readiness responses and the model catalogue exposed by the API.

| # | Test method | Test intent |
|---:|---|---|
| 1 | `healthEndpointReturnsOk` | Checks that the health endpoint returns the expected healthy/OK response. |
| 2 | `readinessEndpointReturnsReady` | Checks that the readiness endpoint reports the service as ready. |
| 3 | `modelCatalogueContainsFourMediaKeys` | Checks that the model catalogue contains four media keys. |

**Result:** 3 passed, 0 failed, 0 errors, 0 skipped.

### 2.2 `ImageAndAudioApiTest`

**Purpose:** Verify image and audio analysis requests, including valid media submissions and rejection of invalid or mismatched media.

| # | Test method | Test intent |
|---:|---|---|
| 1 | `validImageReturnsAnalysis` | Checks that a valid image request returns an analysis response. |
| 2 | `invalidImageIsRejected` | Checks that an invalid image request is rejected. |
| 3 | `audioEndpointRejectsImageBytes` | Checks that the audio endpoint rejects image data submitted as audio. |
| 4 | `validAudioReturnsAnalysis` | Checks that a valid audio request returns an analysis response. |

**Result:** 4 passed, 0 failed, 0 errors, 0 skipped.

### 2.3 `DuplicateAndAuthApiTest`

**Purpose:** Verify duplicate-comparison behavior and authentication/authorization-related API behavior.

| # | Test method | Test intent |
|---:|---|---|
| 1 | `journalistEndpointRequiresAuthentication` | Checks that the journalist endpoint requires authentication. |
| 2 | `duplicateComparisonRejectsSingleImage` | Checks that duplicate comparison rejects a request containing only one image. |
| 3 | `privilegedSelfRegistrationIsRejected` | Checks that self-registration for a privileged role is rejected. |
| 4 | `anonymousUserGetsPublicContext` | Checks that an anonymous user receives the public context. |
| 5 | `exactDuplicateImagesAreGrouped` | Checks that exact duplicate images are grouped together. |

**Result:** 5 passed, 0 failed, 0 errors, 0 skipped.

### 2.4 `VideoAndJobsApiTest`

**Purpose:** Verify video submission and asynchronous job lookup behavior.

| # | Test method | Test intent |
|---:|---|---|
| 1 | `unknownJobReturnsNotFound` | Checks that querying an unknown job returns a not-found response. |
| 2 | `videoSubmissionCreatesPollableJob(Path)` | Checks that video submission creates a job that can subsequently be polled. |

**Result:** 2 passed, 0 failed, 0 errors, 0 skipped.

---

## 3. Coverage of the API Test Scope

Based on the names and grouping of the reported test methods, the JUnit 5 integration suite covers these API areas:

- **Health and readiness:** service health and readiness endpoints.
- **Model catalogue:** presence of the four reported media keys.
- **Image analysis:** valid image analysis and invalid image rejection.
- **Audio analysis:** valid audio analysis and rejection of image bytes at the audio endpoint.
- **Duplicate detection:** single-image validation and exact-duplicate grouping.
- **Authentication and role protection:** journalist endpoint authentication, privileged self-registration rejection, and anonymous public context.
- **Video and asynchronous jobs:** unknown-job not-found behavior and creation of a pollable job after video submission.

This is an API integration test summary. It is not a source-code coverage report and does not establish line, branch, or method coverage.

---

## 4. Test Environment Recorded in Surefire Reports

| Property | Recorded value |
|---|---|
| Java specification version | 22 |
| Java runtime version | 22.0.1 |
| JUnit Jupiter | 5.13.1 |
| Maven Surefire | 3.0.2 |
| Operating system | Windows 11 |
| Architecture | amd64 |
| API base URL | `http://127.0.0.1:8000` |
| Maven test project directory | `junit-api-tests` |

---

## 5. Reproducing the Test Run

1. Start the Mad Eye Moody Lens API so it is reachable at the configured base URL, `http://127.0.0.1:8000`.
2. Open a terminal in the `junit-api-tests` Maven project directory.
3. Run the Maven test lifecycle:

```bash
mvn test
```

4. Review the generated Surefire reports under:

```text
junit-api-tests/
└── target/
    └── surefire-reports/
        ├── com.madeye.tests.HealthAndModelsApiTest.txt
        ├── com.madeye.tests.ImageAndAudioApiTest.txt
        ├── com.madeye.tests.DuplicateAndAuthApiTest.txt
        ├── com.madeye.tests.VideoAndJobsApiTest.txt
        ├── TEST-com.madeye.tests.HealthAndModelsApiTest.xml
        ├── TEST-com.madeye.tests.ImageAndAudioApiTest.xml
        ├── TEST-com.madeye.tests.DuplicateAndAuthApiTest.xml
        └── TEST-com.madeye.tests.VideoAndJobsApiTest.xml
```

---

## 6. Source Reports Used

This document was prepared from the eight report files supplied for this task:

- `com.madeye.tests.HealthAndModelsApiTest.txt`
- `TEST-com.madeye.tests.HealthAndModelsApiTest.xml`
- `com.madeye.tests.ImageAndAudioApiTest.txt`
- `TEST-com.madeye.tests.ImageAndAudioApiTest.xml`
- `com.madeye.tests.DuplicateAndAuthApiTest.txt`
- `TEST-com.madeye.tests.DuplicateAndAuthApiTest.xml`
- `com.madeye.tests.VideoAndJobsApiTest.txt`
- `TEST-com.madeye.tests.VideoAndJobsApiTest.xml`

**Documentation note:** The supplied reports establish the test names, per-class counts, execution times, and pass/fail/skip totals. They do not include the Java test source code or detailed assertion messages. For that reason, the test intents above are concise interpretations of the method names, not quotations of the underlying assertions.
