# GUI Testing

## Overview

GUI testing checks the website through the controls and feedback presented to the user. It covers navigation, file selection, processing states, results, history, provider settings and exports.

This document contains the GUI test plan and manual procedure, reviewed on **2 December 2026** against `main` at `735d87559416ae86f88c9cce1329fbd372e6a248`. Cases describe acceptance expectations, not recorded passes. The limited browser observations in the [UI/UX capture record](../07-ui-ux/interface-screenshots/README.md) do not constitute execution of this full plan.

## Scope and Related Testing

The scope is the React website in `functional-ui-models-backend/frontend/`: image, audio and video analysis, duplicate image detection, SHA-256 utilities, the EXIF viewer, **File Signature Analyzer**, **Hexadecimal File Viewer**, history and external-provider settings. Account/role security and extension interfaces retain their separate test guides; this plan does not claim coverage of them.

Use the existing EQA sheets for representative inputs and validation limits. This document checks how those inputs are handled on screen. It does not repeat the equivalence classes, backend test cases or general regression-testing guidance.

The existing input guides are under `docs/eqa-analysis/`, and the regression overview is under `docs/regression_testing/`. [UI/UX documentation](../07-ui-ux/README.md) supplies wireframes, screenshot evidence and user workflows. Keep case execution records with this plan and link each record to its screenshot and workflow ID.

## Before Testing

1. Record the commit SHA, application URL, operating system, browser version and viewport size.
2. Confirm that the website and required services are available. Record whether the run uses real models, stub detectors or simulated responses.
3. Prepare small image, speech and video samples, a pair of duplicate images, files with known hashes, and images with and without EXIF metadata. Use the existing EQA guides to select invalid inputs.
4. Record the starting history and provider configuration. Use test credentials and remove secrets from captured evidence.
5. Confirm upload limits and available controls against the tested revision. Several existing EQA sheets describe an earlier source snapshot.
6. Prepare a genuine PNG and a byte-identical copy renamed `.jpg`, an empty file, a truncated PNG prefix, deterministic unknown bytes, a real container and a non-zero-offset signature fixture. For hex tests, prepare known ASCII/control bytes, a file longer than 4,096 bytes, and a pattern spanning the 262,144-byte search boundary. Record fixture size and SHA-256; never use private evidence or credentials in shared screenshots.
7. Use a fresh browser profile for destructive history/reset cases. Run dependency failures only in a local test environment, with request interception or explicit test services. Label every simulated condition and restore it before the recovery attempt.

With real models, check that the displayed verdict and scores match the returned result. Do not require a particular real/fake verdict for an ordinary sample. Use clearly identified simulated responses when a specific result or failure state must be exercised.

## GUI Test Cases

| ID | Test procedure | Expected result |
| --- | --- | --- |
| GUI-01 | Open each main navigation destination, including both new utilities, then return to the analyser. Repeat with direct links, reload and browser Back/Forward. | The URL, visible view and current-tool indicator agree. Navigation does not resurrect stale signature context. A reload requires reselecting local files. |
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
| GUI-17 | Download each export offered by the tested features: duplicate report, hash data and EXIF data. | The downloaded file opens in the expected format and contains the selected result. Repeating the action does not export stale data. Signature Analyzer has no report export in this revision; hex clipboard actions are covered separately in GUI-34. |
| GUI-18 | Complete a core journey using only the keyboard, including tabs and provider settings. | Controls are reachable and operable. Focus is visible, follows a sensible order and returns appropriately when a dialog closes. |
| GUI-19 | Inspect labels, errors, progress and results with a screen reader. | Controls have meaningful names. Important updates are announced without repeatedly reading the entire result or leaving the user unaware of completion. |
| GUI-20 | Repeat navigation, upload, result review and settings at 390 and 320 CSS pixels, and at 200% browser zoom. Include signature comparison and all hex controls. | Text and essential controls remain readable and reachable. Content does not overlap or disappear. The hex grid may scroll horizontally within its region; surrounding controls and explanatory text reflow. |
| GUI-21 | Inspect verdicts, focus indicators and motion with the system's reduced-motion setting enabled. | Meaning is conveyed through text as well as colour, contrast supports reading and operation, and motion respects the user preference. |
| GUI-22 | Repeat the core navigation, upload, result and export cases in another supported browser. | The same essential workflow is usable. Record browser-specific failures and any documented compatibility limits. |

### File Signature Analyzer

| ID | Test procedure | Expected result |
| --- | --- | --- |
| GUI-23 | Open File Signature Analyzer; choose a genuine PNG, then repeat using drag and drop. | Selection starts inspection automatically. File identity, detected format, status, evidence level, extension/MIME comparison, signature bytes and structural findings refer to the chosen file. There is no separate Analyze button. |
| GUI-24 | Inspect a byte-identical PNG renamed `.jpg`; separately supply correct extension with an incorrect browser MIME using a controlled browser fixture. | Renaming does not change the detected PNG format. Extension and MIME assessments reflect their respective mismatches; the summary follows classifier precedence. Neither mismatch nor matching bytes is described as proof of malware, safety or authenticity. Record controlled MIME injection separately from native-picker behaviour. |
| GUI-25 | Inspect deterministic unknown bytes, an empty file and a truncated PNG prefix; replace each with a valid file. | Unknown data produces `UNKNOWN FORMAT`; empty/truncated data produces `INSUFFICIENT DATA`. These are analysis outcomes, distinct from a file-read error. No stale format or successful structural finding is invented. A valid replacement recovers. |
| GUI-26 | Inspect a genuine ZIP-based document and a fixture with a known structural warning; expand Lightweight structural checks. | Shared-container evidence remains qualified (`POSSIBLE CONTAINER FORMAT` where applicable). Evidence level, warnings and limitations remain readable. A header match does not imply full decoding or archive validation. |
| GUI-27 | Inspect PNG at offset 0 and a genuine TAR with `ustar` at 257; choose Open in Hex Viewer. | The same file opens, with the expected signature offset, length and bytes selected/highlighted. PNG covers 0–7; TAR covers 257–261. The row/window start can be aligned earlier than the signature. The banner retains the evidence caveat. |
| GUI-28 | After completion, use Clear Inspection, reselect the same file and select a replacement. Exercise a delayed read through a labelled harness if necessary. | Clear removes identity, evidence and errors. Reselection works. Controls disabled during inspection do not start duplicate reads; an older completion never replaces newer file state. Do not assume Clear is enabled while inspection is running. |
| GUI-29 | Attempt a file just above the 2 GiB limit; simulate a rejected local slice read, then choose a valid small file. | Size/read failure has a useful error and recovery action. No partial or previous result is presented as success. The recovered inspection completes. Real boundary files and mocked size/read tests are reported separately. |

### Hexadecimal File Viewer

| ID | Test procedure | Expected result |
| --- | --- | --- |
| GUI-30 | Open Hex Viewer independently; select known ASCII/control bytes using the picker and drag/drop. Change row width to 8, 16 and 32 B. | Raw Binary Mode makes no detected-format claim. Offset, uppercase hex and ASCII columns agree with the fixture; bytes outside printable `0x20–0x7E` render as dots. Width changes preserve byte identity and order. |
| GUI-31 | Open an empty file, a one-byte file and a file ending in a partial row; then attempt a file above 2 GiB. | Empty File (0 Bytes) is a valid state with no invented byte. Final partial rows do not expose padding as selectable file data. Oversized input produces an error and permits recovery. |
| GUI-32 | On a file longer than 4,096 bytes, use First, Next Page, Prev Page and Last; jump to decimal 256 and hex `100` / `0x100`; try `xyz`, `-1` and an offset equal to file size. | Valid bases identify the same byte position in a row-aligned window. Displayed ranges and boundary buttons are accurate; invalid jumps report errors without replacing valid bytes. |
| GUI-33 | Click a byte, Shift-click a range, then use Arrow and Shift+Arrow keys across a row and the 4,096-byte window boundary. | Selection start/end/count agree in both columns and the inspector. Keyboard focus follows the selected byte when a new window loads and never moves beyond the file. |
| GUI-34 | Copy HEX, ASCII and Offset for known selections; deny clipboard permission and retry; select more than 65,536 bytes across windows. | Clipboard values match the current range. Denial produces manual-copy feedback, not a success message. An over-limit selection reports an error and does not copy a silently truncated result. No source file is modified. |
| GUI-35 | Search known hex pairs and case-insensitive ASCII; use Next/Previous Match and test a missing query. Include a match crossing the 262,144-byte boundary. | Match count, active offset, selection and window agree. Navigation wraps between matches. A cross-chunk match appears once. No-match feedback states the scanned extent. |
| GUI-36 | Search odd/non-hex input and a query over 128 bytes; use fixtures exceeding 1,000 matches and the 256 MiB scan limit. | Invalid input gives actionable feedback. Truncated search is explicitly labelled with its cap; no-match is not represented as a full-file guarantee beyond the scanned range. |
| GUI-37 | Cancel an active search; search again, replace the file and Clear / Reset. Exercise delayed reads when ordinary files finish too quickly. | Pending state ends; cancelled/older results do not reappear or overwrite the current file. Reset clears bytes, selection, search results and signature context. Replacement starts in Raw Binary Mode. |
| GUI-38 | After a signature handoff, use Focus Highlighted Bytes / Jump to Signature, then navigate away and reopen Hex Viewer independently; repeat Back/Forward and reload. | Jump restores the correct evidence region. Independent entry/history traversal does not retain a previous file's signature claim. Reload does not restore local file bytes; file selection is required. |

### Reliability and shared utility behaviour

| ID | Test procedure | Expected result |
| --- | --- | --- |
| GUI-39 | Load the frontend, then block API access. Inspect files and navigate between the signature and hex tools. Observe Network requests and storage before/after. | Both local utilities continue working despite unavailable model services. No selected file bytes or content-derived results are sent to an endpoint or persisted by these tools. Existing app status/auth requests may still occur; their existence alone is not a file-upload failure. |
| GUI-40 | Repeat open → inspect → handoff → search → clear on small and larger fixtures, recording elapsed time, browser memory where available and long tasks. | Results remain correct, controls remain usable and cleared files do not reappear. Record any growth or stalls for diagnosis against the [reliability review procedure](../07-ui-ux/README.md#reliability-review); do not invent a latency pass threshold. |

Run GUI-18–22 for both new tools. Include filename/byte strings resembling HTML and confirm they render as text, with no script execution. Test unknown-result handoff availability against whether an actual signature offset exists; do not require an Open in Hex Viewer button for every outcome.

### Revision-specific limits

These are source limits, **not measured performance guarantees**. KiB, MiB and GiB here use powers of 1,024; the interface may label them KB/MB/GB.

| Boundary | Current value | Source |
| --- | --- | --- |
| Maximum input, both tools | 2,147,483,648 bytes (2 GiB); larger rejected | [Signature constants](../../functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/constants/file-signatures.ts), [hex reader](../../functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts) |
| Signature reads | Up to 65,536 header bytes; up to 1,024 extra tail bytes for larger JPEG/PDF inputs | [Signature service](../../functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/services/signature-detection.service.ts) |
| Visible hex read | 4,096 bytes by default; service ceiling 16,384; row widths 8 / 16 / 32 | [Byte ranges](../../functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/utils/byte-range.ts) |
| Selection read/copy | 65,536 bytes | [Hex reader](../../functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts) |
| Search | 262,144-byte chunks; 128-byte query; 1,000 matches; 268,435,456-byte scan | [Search service](../../functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts) |

Run the media cases for image, audio and video separately. Run GUI-17 for each available export rather than treating one successful download as coverage of all exports.

## Manual Execution

Follow each case in the table and compare the visible outcome with the expected result. Use the feature EQA guides for sample inputs. API checks may support diagnosis, but they do not replace observing the GUI case.

For GUI-18, use Tab, Shift+Tab, Enter, Space and the media tabs' arrow-key controls. Check focus when opening and closing provider settings and after errors or results. For GUI-19, record the screen reader used; VoiceOver with Safari or NVDA with Firefox are suitable combinations.

For GUI-20, record desktop, 390-pixel and 320-pixel CSS viewport sizes and the separate 200% zoom run. For a WCAG reflow review, also check 1280 pixels at 400% zoom (equivalent to 320 CSS pixels); a mobile screenshot alone does not verify zoom. See [W3C reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html). For GUI-21, use browser inspection or a contrast checker alongside visual review. Detailed accessibility findings belong in the non-functional testing record and should be linked to the affected GUI case.

Run a short risk-based smoke set first: GUI-01, GUI-11, GUI-23–25, GUI-27, GUI-30, GUI-32, GUI-35, GUI-37 and GUI-39, plus keyboard access to the affected controls. This prioritises truthful evidence, recovery and the new integration; it does not replace the full plan. Existing `tests/fileSignatureAnalyzer.test.mjs`, `tests/hexViewer.test.mjs` and `tests/navigationSync.test.mjs` exercise service/navigation logic, not complete rendered GUI journeys. Run them using the Node version required by the current package scripts and record their results separately.

## Results and Defects

Record each execution using the following format. Keep separate rows for different media types, exports and browser configurations.

| Test ID / workflow | Environment and input | Steps performed | Expected result | Actual result / duration | Status | Evidence / defect |
| --- | --- | --- | --- | --- | --- | --- |
| GUI-xx / WF-xx | Commit, browser, viewport, fixture hash, real/simulated dependency | Numbered actions | Observable outcome | Enter after execution | Pass / Fail / Not tested / Not applicable | Screenshot, output or issue link |

- **Pass:** the observed outcome matches the expected result.
- **Fail:** the observed outcome differs. Record reproduction steps, severity and evidence in a defect report.
- **Not tested:** execution was not completed. State the missing fixture, service, browser or other blocker.
- **Not applicable:** the tested revision genuinely does not offer the control/feature; record source evidence. A broken implemented control is a failure, not an exclusion.

Keep interface screenshots under [interface-screenshots](../07-ui-ux/interface-screenshots/README.md) and reference their saved paths from the execution record. For subsequent runs use `<run-id>/GUI-<id>-<feature>-<state>-<viewport>.png`; retain the initial capture IDs already indexed there. Capture relevant controls and messages without credentials or private media. Preserve failing evidence before retrying.

Rerun failed cases after a fix and retain the earlier result. Summarise passed, failed and untested cases separately, with unresolved defects and blocked workflows. A test-plan entry, screenshot of an idle screen or successful build is not evidence that a complete workflow passed.

## Completion Criteria

- Every applicable GUI case has an execution record, including separate media and export runs.
- Failures have reproducible defect reports; untested cases have stated reasons.
- Keyboard, screen-reader, responsive-layout and browser checks include their environment and findings.
- Test evidence is linked to the relevant screenshots and user workflows.
- Any automated GUI results identify the tool, configuration and run. Proposed automation is not reported as implemented coverage.
- Any wrong-file evidence, unintended file transmission, inaccessible critical action or unrecoverable pending state is unresolved until reproduced and triaged; do not approve release from screenshots alone. SLOs and performance thresholds require an agreed baseline, not a guessed target.

## Existing Test Guides

These references point to the documents currently published in the repository. Use them for the feature-specific inputs referenced by the GUI cases.

- [Image analysis](../eqa-analysis/image-analysis-eqa-test-guide.md)
- [Audio and video analysis](../eqa-analysis/audio-video-eqa-test-guide.md)
- [Duplicate image detection](../eqa-analysis/duplicate-image-detection-eqa-test-guide.md)
- [SHA-256 utilities](../eqa-analysis/sha256-generator-comparator-eqa-test-guide.md)
- [EXIF viewer](../eqa-analysis/image-metadata-exif-viewer-eqa-test-guide.md)
- [File Signature Analyzer](../eqa-analysis/file-signature-analyzer-eqa-test-guide.md)
- [Hex Viewer](../eqa-analysis/hex-viewer-eqa-test-guide.md)
- [UI/UX workflows and traceability](../07-ui-ux/user-workflows/README.md)
- [Regression testing](../regression_testing/main_regression_testing_report.md)
- [Separate OAuth/RBAC testing](../regression_testing/OAuth_RBAC/readme.md)
- [Frontend source](../../functional-ui-models-backend/frontend/)
