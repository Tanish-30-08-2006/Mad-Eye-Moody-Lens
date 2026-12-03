# User Workflows

Baseline: `main` at `735d875`, 2 December 2026. These workflows describe the current website and expected recovery behaviour. Follow the [GUI test plan](../../gui-testing/README.md) to execute them; the [capture record](../interface-screenshots/README.md) identifies the small subset actually observed.

## Workflow map

| ID | User objective | Wireframe | GUI cases | Current capture coverage |
| --- | --- | --- | --- | --- |
| WF-01 | Analyse image, audio or video and review evidence | WF-UI-01 | GUI-01–11, GUI-18–22 | Home only; no model analysis executed |
| WF-02 | Configure a provider and revisit a result | WF-UI-01 | GUI-12–13, GUI-18–22 | Pending |
| WF-03 | Compare duplicate images | WF-UI-02 | GUI-14, GUI-17–22 | Empty screen only |
| WF-04 | Calculate/compare hashes, verify a manifest or inspect EXIF | WF-UI-02 | GUI-15–22 | Empty screens only |
| WF-05 | Identify format and inspect metadata mismatches | WF-UI-03 | GUI-23–26, GUI-28–29, GUI-39–40 | PNG match, renamed PNG and empty-file results |
| WF-06 | Follow a detected signature into raw bytes | WF-UI-03–04 | GUI-27, GUI-33, GUI-38–40 | PNG handoff at offset 0, eight selected bytes |
| WF-07 | Browse, search and copy arbitrary bytes | WF-UI-04–05 | GUI-30–40, GUI-18–22 | Raw file, invalid offset, ASCII matches and empty file |

Wireframes: [screen layouts](../wireframes/README.md). Shared entry points: desktop Tools navigation, mobile navigation and the utility subnavigation. The app also resolves `/file-signature-analyzer` and `/hex-viewer`; ordinary in-app navigation uses `/#file-signature-analyzer` and `/#hex-viewer`. Direct path reloads additionally depend on the host's SPA fallback, which local screenshots do not verify.

## WF-01 — Analyse media

**Preconditions:** appropriate model/service or configured external provider available; small approved fixture; provider/model mode recorded.

1. Open Analyse and select Image, Audio or Video.
2. Select the model/provider, choose or drop a supported file, and resolve validation feedback.
3. Submit once. Observe pending feedback; for native video, distinguish queued/running stages from a terminal result.
4. Review verdict, scores and available evidence against the returned response. Missing evidence and uncertain outcomes remain explicit.
5. Open the saved result through History where supported.

**Recovery:** invalid input → valid replacement; failed service request → visible error → restore dependency → retry. Use Cancel only where available. A cancelled or failed operation must not later replace the current result. Record actual model output rather than asserting a known real/fake verdict for an arbitrary sample.

**Completion evidence:** selected modality/provider, result identity, terminal UI and observed response correspondence. Heatmap evidence requires the original local media; history must not fabricate that media.

## WF-02 — Provider configuration and history

**Preconditions:** dedicated browser profile and test configuration; no private keys in captures.

1. Open provider configuration from the analyser. Check invalid fields and connection-test feedback where offered.
2. Save a valid profile, close the dialog, verify focus return and choose the saved provider.
3. Complete a controlled analysis and open its history entry.
4. Clear history in the test profile and verify the empty state.

**Recovery:** configuration failure leaves an actionable message and permits correction. Unavailable provider credentials must not yield a native-model result labelled as a provider success. Record the actual persistence behaviour of the tested revision; do not infer server-side persistence from a saved browser setting.

**Completion evidence:** profile selection and history/result correspondence with secrets masked. This flow does not validate stakeholder authentication or role authorization.

## WF-03 — Duplicate image comparison

**Preconditions:** valid pair, a distinct image and an invalid fixture; duplicate service available.

1. Open Duplicate Image Detector, add images and confirm counts/validation.
2. Remove and replace an entry, then submit a valid comparison.
3. Review groups/scores and individual failures in a mixed-validity batch.
4. Download the offered report and match its contents to the current comparison.

**Recovery:** too few/invalid images → repair queue; service failure → restore service → retry. A partial failure must remain visible rather than implying every file was compared successfully.

## WF-04 — Hash and EXIF utilities

These are separate journeys sharing the utility navigation.

- **Hashes:** add known files → remove an entry → generate SHA-256 → compare known equal/unequal digests → verify a known manifest → export the current data. Verify against an independently calculated digest, not only another value rendered by the same component.
- **EXIF:** choose an image with known metadata → review preview/fields → replace with metadata-free image → observe the no-metadata state → export where offered. A parse/read failure remains distinct from absent metadata.

**Recovery:** correct invalid input and retry; previous hashes, previews or metadata must not be attributed to a replacement. Evidence includes the fixture hash and actual export contents; empty-page captures do not cover these operations.

## WF-05 — Inspect a file signature

**Preconditions:** the loaded frontend, a genuine PNG, its renamed `.jpg` copy and controlled edge fixtures. No model API is required for inspection.

1. Open File Signature Analyzer. Choose or drop any file; the inspection starts automatically.
2. Observe the inspecting state if it lasts long enough, then verify filename, detected format, evidence level and bytes read.
3. Compare filename extension and browser MIME with detected bytes. Inspect offset, length and observed signature.
4. Expand structural checks and limitations. Treat containers and content heuristics as qualified evidence.
5. Replace with the renamed PNG. Confirm that it remains detected as PNG with a mismatch. Replace with an empty file and confirm `INSUFFICIENT DATA`.
6. Clear Inspection after completion, then reselect the original file.

**Recovery:** unknown/insufficient data is a completed inspection with limited evidence; read/size failures are errors requiring replacement or clear. Selection and clear are disabled while inspection is running in this revision. A summary status can reflect precedence between multiple issues, so inspect the detailed comparisons too.

**Completion evidence:** three-way comparison, offset/length and qualifications for the same fixture. No signature match can establish that a file is safe, authentic or fully decodable.

## WF-06 — Signature-to-hex handoff

```mermaid
flowchart TD
    A[Select file in Signature Analyzer] --> B[Inspect local header and applicable tail]
    B --> C{Result has a signature offset?}
    C -->|No| D[Review unknown or insufficient evidence]
    C -->|Yes| E[Open in Hex Viewer]
    E --> F[Same File and signature context]
    F --> G[Aligned byte window and selected signature range]
    G --> H[Compare bytes, offset, length and evidence banner]
    H --> I[Focus Highlighted Bytes or Jump to Signature]
    H --> J[Leave tool, history traversal or reload]
    J --> K[Clear stale launch context; reselect file as needed]
```

**Preconditions:** a completed signature result with an offset; do not invent a handoff for unknown data.

1. For PNG, note offset 0, length 8 and `89 50 4E 47 0D 0A 1A 0A`.
2. Choose Open in Hex Viewer. Verify the same filename/size, evidence banner and selection 0–7. Compare hex and ASCII representations.
3. Move away from the signature, then use either signature-focus control to return.
4. Repeat with a genuine TAR: `ustar` at decimal 257 (`0x101`), length 5. Expect the visible row to begin before the signature as required by row alignment.
5. Leave and independently reopen Hex Viewer, then test Back/Forward and reload. No previous signature claim should attach to a newly selected file.

**Recovery:** if a handoff opens the wrong file/window or loses its range, preserve both screens and treat the integration as failed even if the route changed correctly. Browser refresh cannot restore an in-memory `File`; select it again.

**Completion evidence:** paired signature and hex screenshots, fixture digest, expected/actual offset and length. The initial captures verify PNG only; TAR and history traversal remain untested.

## WF-07 — Browse/search raw bytes

**Preconditions:** frontend already loaded, known binary fixture, plain-text destination for clipboard verification.

1. Enter Hex Viewer independently and choose a file. Confirm Raw Binary Mode and file metadata.
2. Compare offsets/hex/ASCII with known bytes; change row width and page through a longer file.
3. Use Hex or Decimal jump with valid/invalid offsets. A jump displays a row-aligned window; it need not select the exact target byte.
4. Click a byte; extend the range with Shift-click or Shift+Arrow. Inspect start/end/count and copy HEX, ASCII or Offset.
5. Search hex bytes or case-insensitive ASCII. Review match count and offset, move between matches, then try an absent query.
6. Exercise Cancel while searching, replace the file, then Clear / Reset.

**Recovery:** malformed search → edit query; out-of-range jump → valid offset; clipboard denial → manual-copy feedback; over-limit selection → smaller range. Search stopping at 1,000 matches or 256 MiB must preserve its limit notice. Neither a capped search nor an empty result proves the pattern is absent from unscanned bytes.

**Completion evidence:** known bytes, displayed range, query/match offsets, copied text and cleared state. Use GUI-37 for delayed-completion races and GUI-39 for a labelled API outage. Do not claim general offline availability: an initial uncached frontend load still requires its assets.
