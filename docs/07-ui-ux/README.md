# UI/UX Documentation

**Baseline:** `main`, `735d87559416ae86f88c9cce1329fbd372e6a248`, reviewed 2 December 2026. Scope: the React website and its forensic utilities. These documents describe the implemented interface and the acceptance checks to apply; they are not a redesign or a claim that every test has passed.

```text
07-ui-ux/
├── README.md
├── wireframes/
│   └── README.md
├── interface-screenshots/
│   ├── README.md
│   ├── capture.cjs
│   └── assets/
└── user-workflows/
    └── README.md
```

| Artifact | Purpose | Read with |
| --- | --- | --- |
| [Wireframes](wireframes/README.md) | Source-derived screen structure, states and responsive expectations | Actual captures; wireframes are schematic, not pixel specifications |
| [Interface screenshots](interface-screenshots/README.md) | Real rendered states with capture environment, fixture provenance and limitations | Case-level execution records |
| [User workflows](user-workflows/README.md) | Entry conditions, user actions, success, failure and recovery paths | [GUI testing plan](../gui-testing/README.md) |

## Design and evidence rules

- Preserve the distinction between model verdicts, structural signature evidence and raw bytes. A matching header does not certify authenticity or safety; a mismatched extension is not a malware verdict.
- Represent empty, pending, unknown, insufficient-data and failed states separately. Make retry, replace, clear and navigation reachable where the implementation offers them.
- Keep filename, byte offset, selection, search and result identity consistent. Navigation must not attach previous evidence to a new file.
- Use text alongside status colours, visible focus, meaningful control names and local scrolling for wide binary tables. Test keyboard and screen-reader behaviour separately from screenshots.
- Maintain traceability: **workflow → wireframe → GUI case → execution record → screenshot/defect**. Capture only synthetic or approved non-sensitive fixtures; omit credentials, private media and full diagnostic payloads.

## Reliability review

These are project-specific applications of SRE techniques, scaled to a CPU-constrained coursework application. Black-box checks observe what the user can complete; source/service tests explain failures. Google's [monitoring guidance](https://sre.google/sre-book/monitoring-distributed-systems/) motivates monitoring latency, traffic, errors and saturation. The table below is a proposed measurement procedure, not installed telemetry.

| Signal | Observation in this project | Record and interpretation |
| --- | --- | --- |
| Latency | Selection to signature result; hex page request to visible bytes; search start to completion; analysis start to terminal state | Use monotonic browser timings. Separate local utilities from network/model analysis and cold from warm runs. Record file bytes, browser, hardware and actual durations. |
| Traffic/work | User operations, analysis submissions and search scanned bytes | Record attempts/completions and duplicate submissions. App model-status requests are distinct from file uploads. |
| Errors | Wrong-file results, rejected reads, unexpected failures, missing recovery, stale highlights | Separate expected invalid-input rejection, cancellation and injected failures from unexpected valid-input failure. Preserve reproduction and failing evidence. |
| Saturation | Browser long tasks/memory where measurable; model queue delay and worker resource limits when services run | Compare the same fixture sequence before/after reset. Bounded reads do not prove bounded total browser memory; watch retained state and DOM cost. |

For a repeatable local review, use a small known fixture and a larger fixture, record exact sizes/hashes, and run ten open → inspect → handoff → search → clear cycles per browser. Record every duration, maximum, median and stalls; ten observations are exploratory, not a reliable tail-latency SLO. Repeat failed recovery and cross-file races with explicitly labelled delayed reads. Do not upload files or collect telemetry as part of this documentation task.

Define a candidate completion SLI as **correct terminal outcomes / eligible valid-input attempts** for each workflow separately. Exclude intentional cancellation and invalid inputs with recorded counts; report injected-failure recovery as a separate cohort. Define a latency SLI only after agreeing a duration threshold for that workflow and reference machine. Unknown format can be a correct outcome for genuinely unknown bytes. A screenshot or HTTP 200 without correct visible evidence is insufficient.

No numerical production SLO or error budget is established by this package. Owners should first baseline real usage, agree targets and an observation window, then derive an error budget from eligible attempts and the agreed objective. This follows the user-oriented approach in [Implementing SLOs](https://sre.google/workbook/implementing-slos/).

## Failure and recovery review

| Controlled condition | User-visible expectation | Relevant cases |
| --- | --- | --- |
| Model API unavailable after frontend load | Local signature/hex functions remain usable; model availability remains truthful | GUI-11, GUI-39 |
| Local file read rejects | Useful error, no false success, small valid replacement recovers | GUI-29, GUI-31 |
| Search cancelled or old read finishes late | Pending state exits; previous result cannot replace the current file | GUI-28, GUI-37 |
| Clipboard unavailable | Manual-copy feedback; no claim that copying succeeded | GUI-34 |
| Search/selection resource limit | Explicit cap or error with the inspected scope preserved | GUI-34, GUI-36 |
| Browser Back/Forward or reload | Route and view agree; stale signature/file context is removed | GUI-01, GUI-38 |

Apply failure injection only to a local test instance and restore the condition before verifying recovery. Record whether a condition was exercised through ordinary controls, browser interception or a service test. Never report mocked behaviour as a successful real-service run.

## Review and maintenance

Before a release review, run the GUI smoke set and all changed workflow cases. Treat wrong-file evidence, unintended byte transmission, unusable critical controls and unrecoverable pending states as release-blocking findings pending owner triage. Capture severity, impact, steps, expected/actual state, commit and evidence. Recheck the affected workflow after a fix and retain the original failure record.

Whenever routes, labels, limits or component structure change, update the linked workflow, wireframe, GUI case and affected capture together. Keep older evidence under its run identifier; never silently relabel a screenshot as belonging to a newer commit. Only recorded execution can change a case to Pass.

Source anchors: [App composition](../../functional-ui-models-backend/frontend/src/App.tsx), [route synchronization](../../functional-ui-models-backend/frontend/src/utils/app-navigation.ts), [signature utility](../../functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/), [hex utility](../../functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/).
