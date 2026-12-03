# Interface Screenshots and Capture Record

These are actual browser captures of the local website, not generated mockups. Run **UI-20261202-01** used `main` at `735d87559416ae86f88c9cce1329fbd372e6a248` on 2 December 2026. [Capture metadata](assets/capture-metadata.json) records the exact timestamp, browser version, fixture hashes and PNG checksums.

## Environment and scope

| Setting | Value |
| --- | --- |
| Frontend | Vite development server, `http://127.0.0.1:5178` |
| Browser / host | Playwright-driven Chromium headless shell 156.0.8078.4; macOS |
| Desktop | 1440 × 1000 CSS pixels, device scale factor 1 |
| Narrow viewport | 390 × 844 CSS pixels, same browser; viewport simulation, not a physical phone |
| Capture | Full-page PNG from scroll position 0; image height varies with content |
| Motion | `prefers-reduced-motion: reduce`; this setting is not a completed motion audit |
| Dependency mode | All requests to this app's `/api/` endpoints deliberately aborted; no real backend, provider, models or account login used |
| Input method | Browser file input populated by Playwright with synthetic `File` data and explicit MIME; native OS picker and drag/drop not exercised |

The shell may display **Backend offline** and the duplicate page may display an availability warning. These are expected consequences of the capture environment. The file signature and hex computations themselves run unmodified. No simulated analysis response was substituted for them.

## Screenshot index

| Capture | Screen/state | Workflow / GUI coverage |
| --- | --- | --- |
| [APP-01](assets/APP-01-home-desktop.png) | Home, analyser and information sections; backend unavailable | WF-01; GUI-01 layout only |
| [APP-02](assets/APP-02-duplicates-desktop.png) | Duplicate detector empty input / offline notice | WF-03; GUI-14 layout only |
| [APP-03](assets/APP-03-sha256-desktop.png) | SHA-256 generator empty state | WF-04; GUI-15 layout only |
| [APP-04](assets/APP-04-exif-desktop.png) | EXIF viewer empty state | WF-04; GUI-16 layout only |
| [SIG-01](assets/SIG-01-empty-desktop.png) | Signature Analyzer before file selection | WF-05; GUI-23 initial state |
| [SIG-02](assets/SIG-02-match-desktop.png) | Genuine PNG, `MATCH`, three-way comparison and signature evidence | WF-05; GUI-23 picker subset |
| [SIG-03](assets/SIG-03-mismatch-desktop.png) | Same PNG bytes named `renamed.jpg`, MIME `image/jpeg`, `EXTENSION MISMATCH` | WF-05; GUI-24 combined extension/MIME mismatch subset |
| [SIG-04](assets/SIG-04-mismatch-mobile.png) | Same mismatch at 390 pixels | WF-05; GUI-20 visual sample only |
| [SIG-05](assets/SIG-05-insufficient-data-desktop.png) | Zero-byte file, `INSUFFICIENT DATA` | WF-05; GUI-25 empty-input subset |
| [HEX-01](assets/HEX-01-signature-handoff-desktop.png) | PNG handoff, evidence banner, selected offsets 0–7 | WF-06; GUI-27 offset-zero subset |
| [HEX-02](assets/HEX-02-signature-handoff-mobile.png) | Same handoff at 390 pixels; grid extends within its scroll area | WF-06; GUI-20 visual sample only |
| [HEX-03](assets/HEX-03-raw-bytes-desktop.png) | Independent entry with known text/control bytes and Raw Binary Mode | WF-07; GUI-30 default-width subset |
| [HEX-04](assets/HEX-04-invalid-offset-desktop.png) | `xyz` rejected as a hexadecimal offset | WF-07; GUI-32 invalid-format subset |
| [HEX-05](assets/HEX-05-ascii-search-desktop.png) | ASCII `hello` matches both `HELLO` and `hello`; first of two selected | WF-07; GUI-35 ASCII subset |
| [HEX-06](assets/HEX-06-empty-file-desktop.png) | Replacement with zero-byte file; Empty File (0 Bytes) | WF-07; GUI-31 zero-byte subset |

HEX-05 and HEX-06 continue the same browser interaction as HEX-04. They retain the `xyz` offset field and its validation message. This is the observed interface state, not a claim that the offset-error recovery path passed. Subsequent GUI-32/37 execution should check correcting the input and clearing/resetting the workspace explicitly.

## Fixture provenance

The [capture harness](capture.cjs) embeds all input bytes; no private or downloaded media is used.

| Fixture | Construction | Expected observation |
| --- | --- | --- |
| `sample.png` | Valid 1 × 1 RGB PNG generated with PNG IHDR/IDAT/IEND chunks and CRCs, 69 bytes | PNG signature at 0, length 8 |
| `renamed.jpg` | Identical 69-byte PNG buffer with filename `.jpg` and browser MIME `image/jpeg` | PNG identity retained; metadata mismatches |
| `empty.bin` | Zero bytes | Insufficient signature evidence; valid empty hex view |
| `sample.txt` | 25 bytes: `Moody Lens\nHELLO hello\n\x00\xff` encoded byte-for-byte | ASCII matches at offsets 11 and 17; non-printable bytes shown as dots |

`sample.png` and `renamed.jpg` SHA-256: `2efa408fa3abc7c715d8643803b0fb2fe7503a9b9e0772b26b0ada7db3219dbf`. All fixture sizes and digests are in the metadata file. MIME values were controlled by the harness, so this run does not establish how every operating system identifies a renamed file.

## Observed results and limits

| Check actually performed | Observation | Result for this subset |
| --- | --- | --- |
| PNG signature result | `MATCH`, PNG Image, offset 0 and eight-byte signature rendered | Pass |
| Renamed PNG | `EXTENSION MISMATCH` rendered; underlying PNG identity retained | Pass |
| Empty signature input | `INSUFFICIENT DATA` rendered | Pass |
| Signature-to-hex integration | Viewer opened; eight selected byte cells; evidence banner reported length 8; displayed bytes match PNG header | Pass |
| Invalid hex offset | Alert visible for `xyz` | Pass for rejection only |
| ASCII search | `hello` yielded `1 / 2`; selected bytes/offset correspond to the first `HELLO` | Pass for this query |
| Empty hex file | Dedicated zero-byte heading rendered | Pass for empty state only |
| Runtime observation | Zero uncaught page errors and zero non-GET requests during the final capture sequence | Observed; not a complete privacy/security audit |
| Visual inspection | Screenshots show the intended pages and states; desktop and narrow new-tool captures reviewed | Recorded; not accessibility conformance |

These results do **not** mark entire GUI cases Pass. Remaining work includes native picker/drop, other formats/non-zero offsets, truncation and size limits, larger-file paging, cancellation/races, clipboard handling, API recovery, storage inspection, screen readers, keyboard-only journeys, zoom/reflow at 320 pixels and another browser. No media inference, duplicate comparison, hash/export or EXIF extraction workflow was executed. Build success is not claimed as GUI evidence.

## Reproducing the capture

Use the source revision recorded above. Start the frontend from `functional-ui-models-backend/frontend` after installing its locked dependencies:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5178 --strictPort
```

The capture script requires Playwright and its Chromium browser from a separate tooling installation; it is not a new application dependency. For example, from the repository root:

```sh
npm install --prefix /tmp/mml-ui-capture playwright
/tmp/mml-ui-capture/node_modules/.bin/playwright install chromium
NODE_PATH=/tmp/mml-ui-capture/node_modules \
  MML_CAPTURE_DIR=/tmp/mml-ui-capture/new-run \
  node docs/07-ui-ux/interface-screenshots/capture.cjs
```

Record the installed Playwright/browser version for each new run. `MML_CAPTURE_URL` overrides the localhost frontend URL; `MML_BROWSER_EXECUTABLE` optionally selects an already installed Chromium executable. The script blocks only app `/api/` endpoint requests, preserves frontend module loading, and asserts the recorded subset. Use a local test instance. Review new images before copying them into a new repository run directory and linking case records. Do not overwrite this baseline or label new captures with its commit.

For manual screenshots, record commit, URL, browser/OS, viewport/zoom, fixture digest, dependency mode, actions and expected/actual state. Name subsequent evidence `<run-id>/GUI-<id>-<feature>-<state>-<viewport>.png`. Preserve the failure image before retrying, and keep credentials or private media out of every capture.
