# GUI Testing

## Overview

GUI testing checks the website through the controls and feedback presented to the user. It covers navigation, file selection, processing states, results, history, provider settings and exports.

This document contains the GUI test plan and manual procedure. Test execution is pending; the cases below are expected behaviours, not recorded passes.

## Scope and Related Testing

The scope is the React website in `functional-ui-models-backend/frontend/`: image, audio and video analysis, duplicate image detection, SHA-256 utilities, the EXIF viewer, history and external-provider settings.

Use the existing EQA sheets for representative inputs and validation limits. This document checks how those inputs are handled on screen. It does not repeat the equivalence classes, backend test cases or general regression-testing guidance.

The existing input guides are under `docs/eqa-analysis/`, and the regression overview is under `docs/regression-testing/`. Keep GUI execution records and their screenshot references with this test plan.

## Before Testing

1. Record the commit SHA, application URL, operating system, browser version and viewport size.
2. Confirm that the website and required services are available. Record whether the run uses real models, stub detectors or simulated responses.
3. Prepare small image, speech and video samples, a pair of duplicate images, files with known hashes, and images with and without EXIF metadata. Use the existing EQA guides to select invalid inputs.
4. Record the starting history and provider configuration. Use test credentials and remove secrets from captured evidence.
5. Confirm upload limits and available controls against the tested revision. Several existing EQA sheets describe an earlier source snapshot.

With real models, check that the displayed verdict and scores match the returned result. Do not require a particular real/fake verdict for an ordinary sample. Use clearly identified simulated responses when a specific result or failure state must be exercised.

## GUI Test Cases

| ID | Test procedure | Expected result |
| --- | --- | --- |
| GUI-01 | Open each main navigation destination and return to the analyser. | The intended content opens, navigation remains usable, and the current destination is identifiable. |
| GUI-02 | Switch between Image, Audio and Video before submission. | The active tab, instructions and accepted-input description agree. An earlier result is not presented as a result for the newly selected input. |
| GUI-03 | Open an analyser without choosing a file; then select a supported file using the picker and, separately, drag and drop. | Empty submission is prevented. A valid selection is identified on screen and enables the appropriate action. |
| GUI-04 | Select an invalid input from the relevant EQA sheet, then replace it with a valid file. | A useful validation message appears. The valid replacement clears or updates the error and can be submitted. |
| GUI-05 | Start analysis and attempt to activate submission again while it is pending. | Processing feedback is visible. Repeated activation does not create duplicate submissions. |
| GUI-06 | Submit a video and observe its pending, processing and terminal states. | Progress is distinguishable from completion. Success displays the result; failure displays an error. |
| GUI-07 | Use Cancel while processing, where the control is available. | The UI leaves the pending state, allows another submission and does not later display the cancelled result. Record backend cancellation separately if it is part of the integration tests. |
| GUI-08 | Display authentic, AI-generated and uncertain responses using controlled test data. | Verdict text, scores and status indicators agree with each response. An uncertain result is clearly distinguishable from a confident result. |
| GUI-09 | Display results with zero scores, missing optional evidence and unavailable explanations. | Zero remains a valid displayed value. Missing information is identified as unavailable and is not presented as a successful check. |
| GUI-10 | Inspect a result containing a heatmap or audio/video segments. | Available evidence renders with readable labels and corresponds to the selected result. Empty evidence does not leave a broken panel. |
| GUI-11 | Exercise a failed request or unavailable service, then retry after recovery. | The error is readable, pending controls recover, and the next request can complete. An old result is not presented as the failed request's outcome. |
| GUI-12 | Open provider settings, test invalid configuration, save a valid configuration and close the dialog. Check the audio-provider selector where available. | Validation and connection-test feedback are clear. Saved settings are reflected in the UI, required credentials gate submission, and credentials are masked by default. |
| GUI-13 | Open empty history, complete an analysis, reopen its entry and clear history. | The empty state is clear. The correct saved result opens. Clearing removes entries. Evidence requiring the original media is not fabricated when reopening a result. |
| GUI-14 | Add and remove images in the duplicate detector; compare a valid pair and inspect a mixed-validity batch. | File counts, validation feedback, result groups and failed-file messages match the operation. Use the duplicate-detection EQA sheet for count and content cases. |
| GUI-15 | Add and remove files in the SHA-256 queue, generate hashes, compare hashes and verify a manifest. | Queue changes and validation messages appear correctly. Match and manifest statuses agree with known test data. |
| GUI-16 | Open images with and without EXIF metadata, then test a rejected file. | The preview and metadata belong to the current file. Missing metadata is distinguishable from an extraction or validation error. |
| GUI-17 | Download each export offered by the tested features: duplicate report, hash data and EXIF data. | The downloaded file opens in the expected format and contains the selected result. Repeating the action does not export stale data. |
| GUI-18 | Complete a core journey using only the keyboard, including tabs and provider settings. | Controls are reachable and operable. Focus is visible, follows a sensible order and returns appropriately when a dialog closes. |
| GUI-19 | Inspect labels, errors, progress and results with a screen reader. | Controls have meaningful names. Important updates are announced without repeatedly reading the entire result or leaving the user unaware of completion. |
| GUI-20 | Repeat navigation, upload, result review and settings at a narrow viewport and at 200% zoom. | Text and essential controls remain readable and reachable. Content does not overlap or disappear. Wide data displays remain accessible through an appropriate scroll area. |
| GUI-21 | Inspect verdicts, focus indicators and motion with the system's reduced-motion setting enabled. | Meaning is conveyed through text as well as colour, contrast supports reading and operation, and motion respects the user preference. |
| GUI-22 | Repeat the core navigation, upload, result and export cases in another supported browser. | The same essential workflow is usable. Record browser-specific failures and any documented compatibility limits. |

Run the media cases for image, audio and video separately. Run GUI-17 for each available export rather than treating one successful download as coverage of all exports.

## Manual Execution

Follow each case in the table and compare the visible outcome with the expected result. Use the feature EQA guides for sample inputs. API checks may support diagnosis, but they do not replace observing the GUI case.

For GUI-18, use Tab, Shift+Tab, Enter, Space and the media tabs' arrow-key controls. Check focus when opening and closing provider settings and after errors or results. For GUI-19, record the screen reader used; VoiceOver with Safari or NVDA with Firefox are suitable combinations.

For GUI-20, use a desktop viewport and a narrow viewport such as 390 CSS pixels, then repeat at 200% browser zoom. Record the actual sizes. For GUI-21, use browser inspection or a contrast checker alongside visual review. Detailed WCAG findings belong in the non-functional testing record and should be linked to the affected GUI case.

## Results and Defects

Record each execution using the following format. Keep separate rows for different media types, exports and browser configurations.

| Test ID | Environment and input | Steps performed | Expected result | Actual result | Status | Evidence / defect |
| --- | --- | --- | --- | --- | --- | --- |
| GUI-xx | Commit, browser, viewport and sample | Numbered actions | Observable outcome | Enter after execution | Pass / Fail / Not tested | Screenshot, output or issue link |

- **Pass:** the observed outcome matches the expected result.
- **Fail:** the observed outcome differs. Record reproduction steps, severity and evidence in a defect report.
- **Not tested:** execution was not completed. State the missing fixture, service, browser or other blocker.

Keep interface screenshots with the test-run evidence and reference their saved paths from the execution record. Include the case ID and state in filenames, for example `GUI-11-video-service-error.png`. Capture the relevant controls and message without credentials or private media.

Rerun failed cases after a fix and retain the earlier result. Summarise passed, failed and untested cases separately, with unresolved defects and blocked workflows. A test-plan entry, screenshot of an idle screen or successful build is not evidence that a complete workflow passed.

## Completion Criteria

- Every applicable GUI case has an execution record, including separate media and export runs.
- Failures have reproducible defect reports; untested cases have stated reasons.
- Keyboard, screen-reader, responsive-layout and browser checks include their environment and findings.
- Test evidence is linked to the relevant screenshots and user workflows.
- Any automated GUI results identify the tool, configuration and run. Proposed automation is not reported as implemented coverage.

## Existing Test Guides

These references point to the documents currently published in the repository. Use them for the feature-specific inputs referenced by the GUI cases.

- [Image analysis](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/docs/eqa-analysis/image-analysis-eqa-test-guide.md)
- [Audio and video analysis](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/docs/eqa-analysis/audio-video-eqa-test-guide.md)
- [Duplicate image detection](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/docs/eqa-analysis/duplicate-image-detection-eqa-test-guide.md)
- [SHA-256 utilities](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/docs/eqa-analysis/sha256-generator-comparator-eqa-test-guide.md)
- [EXIF viewer](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/docs/eqa-analysis/image-metadata-exif-viewer-eqa-test-guide.md)
- [Regression testing](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/blob/main/docs/regression-testing/OAuth_RBAC/readme.md)
- [Frontend source](../../functional-ui-models-backend/frontend/)
