# Website Wireframes

Source-derived, low-fidelity wireframes for `main` at `735d875` (2 December 2026). They show information hierarchy and interaction regions rather than exact spacing, styling or a proposed redesign. Compare them with the [actual screenshots](../interface-screenshots/README.md). Labels in brackets describe controls or regions; optional evidence is shown only when available.

## WF-UI-01 — Website shell and media analysis

```text
┌───────────────────────────────────────────────────────────┐
│ Brand  [navigation / Tools]  [History]  status  [account]   │
├───────────────────────────────────────────────────────────┤
│ Hero: purpose, model/service availability                  │
│ ┌──────────────── Analyser ─────────────────────────────┐ │
│ │ [Image] [Audio] [Video]                                │ │
│ │ Model/provider choice       [provider configuration]  │ │
│ │ [File picker / drop region]  selected file + validation│ │
│ │ [Submit]     pending/progress/error state              │ │
│ │ Result: verdict + scores + available evidence          │ │
│ └───────────────────────────────────────────────────────┘ │
│ Detector/tool entry cards · model information             │
│ Audiences · how it works · history · limitations · FAQ    │
│ Get started · footer                                      │
└───────────────────────────────────────────────────────────┘
```

The analyser hosts native and external-provider results. Provider configuration is a dialog with its own validation and close/focus behaviour. Video can enter queued/running stages before a terminal result; model readiness and job progress are not success verdicts. History reopens stored results without reconstructing the original media. Account/stakeholder controls exist in this revision but their authorization flows are outside this package.

**States:** no selection → validated selection → pending → result or recoverable error. **Traceability:** WF-01, WF-02; GUI-01–13, GUI-18–22. Sources: [App](../../../functional-ui-models-backend/frontend/src/App.tsx), [Analyser](../../../functional-ui-models-backend/frontend/src/components/Analyser.tsx), [Chrome](../../../functional-ui-models-backend/frontend/src/components/Chrome.tsx).

## WF-UI-02 — Existing utility pages

```text
┌────────────────── Shared website navigation ──────────────┐
│ [Tool subnavigation: current tool identifiable]           │
│ Tool title · purpose · applicable privacy/limit guidance  │
│ ┌────────────────── Input workspace ────────────────────┐ │
│ │ Duplicate: image queue / remove / compare             │ │
│ │ SHA-256: files / hashes / comparator / manifest       │ │
│ │ EXIF: image input / preview / metadata extraction     │ │
│ └───────────────────────────────────────────────────────┘ │
│ Feedback: validation / progress / failure                 │
│ Results: groups OR hashes/statuses OR metadata fields     │
│ [Available export actions]                               │
└───────────────────────────────────────────────────────────┘
```

These are **three separate screens**, shown together only to explain their shared structure. They have different processing requirements: duplicate detection uses its backend flow, while SHA-256 and EXIF operations run locally. An empty EXIF field is not a successful extraction assertion, and export data must belong to the selected result.

**States:** empty / selected / processing / result / partial failure where supported. **Traceability:** WF-03, WF-04; GUI-14–17, GUI-18–22. Sources: [DuplicateDetector](../../../functional-ui-models-backend/frontend/src/components/DuplicateDetector/), [SHA-256](../../../functional-ui-models-backend/frontend/src/features/forensic-utilities/sha256/), [EXIF](../../../functional-ui-models-backend/frontend/src/features/forensic-utilities/exif-viewer/).

## WF-UI-03 — File Signature Analyzer

```text
┌────────────────── Shared website navigation ──────────────┐
│ [Tool subnavigation]                                     │
│ File Signature Analyzer.                                │
│ Purpose · local inspection / interpretation caveat        │
│ ┌──────────────── Input region ─────────────────────────┐ │
│ │ Drop any file / [Choose File or Select Another File]  │ │
│ │ [Clear Inspection after a file is selected]           │ │
│ └───────────────────────────────────────────────────────┘ │
│ Empty instructions OR inspecting status OR read error    │
│ ┌──────────────── Result identity ──────────────────────┐ │
│ │ Detected format                         [status text] │ │
│ │ Filename · category · MIME · extensions · bytes read  │ │
│ │ Evidence level and basis                             │ │
│ └───────────────────────────────────────────────────────┘ │
│ Extension / MIME / binary-signature comparison table     │
│ Signature evidence            [Open in Hex Viewer]*     │
│ Signature HEX · offset · length · observed bytes         │
│ [Lightweight structural checks disclosure]               │
│ Warnings and limitations                                │
└───────────────────────────────────────────────────────────┘
* Handoff is available when the result supplies a signature offset.
```

Choosing a file starts inspection automatically. File selection/reset controls are disabled while it runs. `UNKNOWN FORMAT` and `INSUFFICIENT DATA` are result classifications; a read failure uses the error state. A match or container classification must retain the limits of header evidence.

**Traceability:** WF-05, WF-06; GUI-23–29, GUI-38–40. Source: [FileSignatureAnalyzerPage](../../../functional-ui-models-backend/frontend/src/features/forensic-utilities/file-signature-analyzer/components/FileSignatureAnalyzerPage.tsx).

## WF-UI-04 — Hexadecimal File Viewer

```text
┌────────────────── Shared website navigation ──────────────┐
│ [Tool subnavigation]                                     │
│ Hexadecimal File Viewer. · read-only/local notice         │
│ [File picker / drop region]                             │
│ Raw Binary Mode OR signature evidence banner             │
│                           [Focus Highlighted Bytes]*    │
│ File summary: name / size / extension / browser MIME      │
│ [8 B] [16 B] [32 B] [Jump to Signature]* [Clear / Reset]  │
│ [First] [Prev Page] [Next Page] [Last]                    │
│ [Hex / Decimal] [offset input] [Jump] · range / error     │
│ [HEX Bytes / ASCII Text] [query] [Search or Cancel]       │
│ [Prev Match] active / total [Next Match] · scope / error  │
│ ┌────────────── Locally scrollable byte grid ───────────┐ │
│ │ Offset     Hex bytes                        ASCII    │ │
│ │ 00000000   89 50 4E 47 0D 0A 1A 0A ...       .PNG.... │ │
│ │ ... selected / signature / search highlight ...      │ │
│ └───────────────────────────────────────────────────────┘ │
│ Selection Inspector: start / end / count / HEX / ASCII   │
│ [Copy HEX] [Copy ASCII] [Copy Offset] [Clear Selection]   │
│ Clipboard feedback or selection limit error             │
└───────────────────────────────────────────────────────────┘
* Signature-context controls appear only after a valid handoff.
```

The grid defaults to 16 bytes per row and a 4,096-byte window. Highlight precedence is selection, active match, signature, other match; selection can visually cover a signature highlight without losing its evidence banner. A zero-byte file has a dedicated empty-file state. Raw bytes never become a format/authenticity verdict merely because a filename has an extension.

**Traceability:** WF-06, WF-07; GUI-27, GUI-30–40. Sources: [HexViewerPage](../../../functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/components/HexViewerPage.tsx), [HexRow](../../../functional-ui-models-backend/frontend/src/features/forensic-utilities/hex-viewer/components/HexRow.tsx).

## WF-UI-05 — Narrow viewport and accessible states

```text
┌─────────────────────────┐
│ Brand     [menu/account]│
│ Tool navigation        │
│ Title / purpose        │
│ Notice                 │
│ Input controls         │
│ Status / error         │
│ Summary cards stacked  │
│ Navigation controls    │
│ Search controls        │
│ ┌───────────────────┐  │
│ │ table/grid ↔      │  │
│ └───────────────────┘  │
│ Selection / evidence   │
│ Copy / recovery actions│
└─────────────────────────┘
```

This is the **acceptance layout**, not evidence that every current breakpoint meets it. At 390 and 320 CSS pixels, toolbars and notices should wrap while the byte grid/comparison table retain a reachable local scroll region. Keyboard focus must remain visible through paging, errors and dialog closure. Screen readers should announce meaningful status changes without reading the entire byte grid repeatedly. Confirm behaviour with GUI-18–21; desktop or mobile captures alone do not establish accessibility conformance. The distinction between reflowing text and necessary two-dimensional tables follows [W3C reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).
