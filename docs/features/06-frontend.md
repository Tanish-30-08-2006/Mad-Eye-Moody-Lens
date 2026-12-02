# Area F: Web frontend and UX

The React app keeps the editorial design system (CLAUDE.md):
- background `#f7f6f2`, accent `#3d7068`, 1 px `#e5e4de` borders, radius ≤ 2 px;
- no gradients;
- Space Mono for numbers;
- verdicts shown with colour + shape + text.

Every feature below must follow it.

---

## F1. Local result history and comparison

| | |
|---|---|
| Priority | **Should** |
| Effort | M (1.5 weeks) |
| Estimated lines | frontend 1,500 · tests 600 → **~2.1k** |

**What it does**
- Keeps the user's past results **in their own browser** (IndexedDB): the result JSON, a small thumbnail generated locally, and the file's SHA-256.
- Filters by verdict, media type and date.
- Side-by-side comparison of two results.
- "Re-analyse with the current models" when the model revisions changed.
- Export or clear everything.

**Privacy.** Nothing leaves the browser. This keeps the server's 7-day retention honest while giving users a history. A "private mode" toggle disables it.

**Status: built.**
- **Storage.** IndexedDB (`lib/historyStore.ts`), up to 100 entries. An entry holds the result, a ~96 px JPEG thumbnail drawn locally from the user's image or video, and the file's SHA-256. the earlier localStorage history is moved over once.
  - If IndexedDB is blocked, a memory store keeps history for the tab, and the page says so.
- **List (`components/History.tsx`):**
  - filters by verdict, type and date (today / 7 / 30 days);
  - per-row remove; export everything as JSON; clear;
  - **private mode**, which saves nothing new and is remembered per browser.
- **Compare.** Tick two rows for a side-by-side table: verdict, overall, each check, the first "why" line, model versions, and "same file" from the SHA-256. Differing rows are marked with a rule and bold text, not colour alone.
- **"Older models · re-analyse".** `GET /models` now reports each model's pinned `revision` (API 1.4, additive). A row whose `model_versions` differ from what the server runs now is flagged. Stub and unpinned revisions are ignored.
- **Deviations, and why:**
  - **"Re-analyse" is a flag, not a button.** History keeps no media, by design, so the user drops the file again. A matching SHA-256 shows up in "compare".
  - **The IndexedDB adapter itself isn't unit-tested.** jsdom has no IndexedDB and no `fake-indexeddb` is installed. The logic is tested through the memory store behind the same interface; the adapter is a thin wrapper, to be covered by the Playwright E2E (H1).

---

## F2. Interactive evidence viewer

| | |
|---|---|
| Priority | **Must** (the UI for areas A and B) |
| Effort | L (3–4 person-weeks) |
| Estimated lines | frontend 3,500 · tests 1,200 → **~4.7k** |

**What it does**
- **Image:** toggleable layers over the local image:
  - Grad-CAM variants (B1);
  - ELA, noise residual and spectrum (A3), plus face boxes;
  - an opacity slider;
  - a magnifier;
  - a "show only the top 10 % cells" mode.
- **Video:**
  - frame scrubber over the 24 sampled frames, with the score curve (Recharts is already a dependency);
  - per-face-track lanes (A7);
  - lip-sync markers (A8);
  - click a point to jump the local `<video>` element to that timestamp.
- **Audio:**
  - waveform + spectrogram computed locally (B2);
  - score lanes per model;
  - watermark spans (A2);
  - play from a window.
- **Evidence summary** (B3) as an ordered list. Each item links to its layer.

**Engineering**
- Canvas rendering in a Web Worker (`OffscreenCanvas`) for large images.
- Keyboard-accessible controls (F4).
- Component tests with Vitest + Testing Library; visual regression with Playwright screenshots (H1).

---

## F3. In-browser pre-screening (privacy mode)

| | |
|---|---|
| Priority | **Could** (a strong privacy story) |
| Effort | M (2 person-weeks) |
| Estimated lines | frontend 1,500 · conversion scripts 300 · tests 600 → **~2.4k** |
| New dependency | Transformers.js (Apache-2.0): runs ONNX models in the browser through ONNX Runtime Web, with WebGPU or a WASM CPU fallback [1] |

**What it does.** An opt-in "analyse on my device" mode:
- runs a quantised ONNX export of the image model (from D1) **in the browser**;
- the file never leaves the device;
- shows a provisional result and offers "send to the server for the full analysis".

**Constraints**
- Download size: the quantised model must stay small enough for a first visit. Measure it, and cache it with the Cache API.
- WebGPU support is uneven across browsers, so the WASM fallback is required [1].
- **Parity.** The browser model's score must be within the D1 parity tolerance of the server's on the fixtures (a test with Playwright + Chrome).

**Licence.** The model weights' licence (CC BY-NC for the image model) still applies when they're served to browsers. Keep it non-commercial and attribute it.

**Status: built, and checked in Chrome with the real model.**
- **Export.** `python -m scripts.export_onnx --only image --web <dir>` writes a browser-compatible int8 copy in Transformers.js' local layout: `<version>/Organika/sdxl-detector/{config, preprocessor_config, onnx/model_quantized.onnx}`, plus `web.json`.
  - The version is the model's SHA-256 prefix. Browsers cache model files by URL, so a re-export gets a new URL, and old versions are deleted.
- **Serving.**
  - The API serves the files at `/api/v1/web-models/` (`MML_WEB_MODELS_DIR`) with `Cache-Control: public, max-age=86400`. That one mechanism works in Vite dev, behind nginx, and on Render.
  - `GET /features` gains `browser_model` (API 1.8). It is offered only when the export is of the served model.
- **Frontend.** On the image tab, a "Privacy mode · check on this device" panel lazy-loads Transformers.js 3.8 (an 856 KB chunk, never in the main bundle) and runs ONNX Runtime Web (WASM, 1 thread).
  - It shows a **provisional** verdict (shape + text) and points to "Analyse image" for the full analysis.
  - Nothing is uploaded; the Chrome check saw only same-origin model and WASM requests.
- **Three problems found only in the real browser, each fixed with a regression test:**
  1. Transformers.js ignores `localModelPath` for names containing `--`, so the export uses the HF id as nested folders.
  2. ONNX Runtime Web has no `ConvInteger` kernel, so the browser copy quantises MatMul/Gemm only. The server keeps the preset, which tracks torch more closely (0.028 vs 0.053).
  3. The default WASM location is a CDN, blocked by CSP and contrary to the privacy promise, so a Vite plugin serves and emits `/ort/*.wasm`. The CSP adds `'wasm-unsafe-eval'` (allows no JS eval) and `connect-src blob:` (to read the local file).
- **Measured.** The model download is 95.4 MB once (Cache API). On the check image, browser 0.56 vs server torch 0.537.
- **Deviation.** The design's Playwright parity test isn't automated: it would need the 95 MB export in CI. The browser check was done by hand, the unit tests mock Transformers.js, and the backend tests check the export's layout and that it contains no `ConvInteger`.
- **Tests.** `src/lib/onDevice.test.tsx` (same-origin only, local blob, label rule, provisional UI, failure, tab gating) and the F3 tests in `tests/test_onnx_runtime.py`.

---

## F4. Accessibility (WCAG 2.2 AA) and internationalisation

| | |
|---|---|
| Priority | **Should** |
| Effort | M (2 weeks) |
| Estimated lines | frontend 2,000 · tests 600 → **~2.6k** (translation files are data; count them separately) |

**What it does**
- An axe-core audit in CI (H1).
- Focus management on the result card.
- Screen-reader text for verdicts and charts (a table alternative for every chart).
- Reduced-motion support.
- Contrast check against the palette.
- **i18n:** English, Hindi and Gujarati (DA-IICT's context), via `react-i18next` or a small homegrown catalogue. Server messages (`{"error": ...}`) gain stable codes, so the UI can translate them. Additive: `{"error": "...", "code": "file_too_large"}`.

**Status: accessibility built; i18n dropped by team decision (English only).**
- **axe in CI.** The new `e2e` job in `.github/workflows/frontend.yml` runs Playwright against the stub stack. `expectAccessible` checks for no serious or critical WCAG 2.0–2.2 A/AA violation, on the home page (desktop and phone) and on each result.
- **Focus management.** When a result arrives (or one is opened from History), `lib/motion.ts showResult` scrolls to it and moves focus to the verdict heading (`tabIndex -1`, ring only for `:focus-visible`). The heading's description gives the probability and the bands in words; the scale itself is `aria-hidden`.
- **Announcements.** Making the whole result card `aria-live` re-read it as each panel loaded. One always-mounted status line now says "Analysis finished: <verdict>, <n> percent." once.
- **Charts.** The score chart's accessible name summarises it (count, highest and lowest point). A "Show these numbers as a table" disclosure lists every window or frame with its percentage and the reading in words. The audio and video lanes already labelled every window; heatmaps have descriptive `alt`; admin views are tables.
- **Reduced motion.** CSS already shortened animations. JavaScript motion now follows the setting too: smooth `scrollIntoView` and the Recharts line animation. Under `reduce`, in-page links jump instead of gliding.
- **Contrast.** `src/lib/a11y.test.tsx` reads the `:root` tokens from `styles.css` and requires 4.5:1 for every text pairing (the lowest is `--uncertain` on `--bg`, 4.77:1) and 3:1 for the focus ring and large grey text. It also requires that `--muted` (1.9:1) is never a text colour. That test caught `.ghost-word`, now `--muted-large`.
- **Tests.** 21 Vitest cases, plus an e2e spec under emulated reduced motion: focus on the verdict, the single announcement, the table, and axe over the expanded card.

---

## F5. Progressive Web App and share target

| | |
|---|---|
| Priority | **Could** |
| Effort | S (1 week) |
| Estimated lines | frontend 500 · tests 200 → **~0.7k** |

**What it does**
- An installable app shell and offline page.
- The **Web Share Target API**: on Android, "Share → Mad-Eye Moody Lens" from the gallery or WhatsApp opens the app with the file preselected. That's the realistic way users meet suspicious media.

**Status: built**, with no build plugin or new dependency.
- **Files.** `public/manifest.webmanifest` (icons generated in the project palette, plus a maskable one) and `public/sw.js`, hand-written plain JS that registers in production builds only.
- **What the worker does:**
  - never touches `/api/*`;
  - serves hashed assets cache-first;
  - fetches pages network-first, falling back to the cached shell and then `offline.html`.
- **Share target:** `POST /share-target`, multipart `file`.
  - The worker parks the file in Cache Storage and redirects to `/?shared=1#analyse`.
  - `src/lib/share.ts` takes it out (deleting it at once), removes the flag from the URL, and preselects it on the right tab. It is **not uploaded** until the user presses Analyse.
  - Over 105 MB, no file, or a share before the worker exists (nginx and Vercel answer 303) each gets a plain-language message.
- **nginx:** `sw.js` uses `expires epoch`, because an `add_header` there would drop the inherited security headers.
- **Checked in Chrome** on a production build: registration, shell cache, share → audio tab preselected, the parked file deleted.
- **Tests:** `src/lib/share.test.tsx` and `src/lib/sw.test.ts`. The worker's real handlers run in Node against a fake Cache Storage.

---

## F6. Admin dashboard

**Status: not included.** It needs a platform-administrator role, which the team's sign-in does not define. Operators use Prometheus and the command-line scripts.

## Sources

1. Transformers.js WebGPU guide: https://huggingface.co/docs/transformers.js/guides/webgpu · WebGPU vs WASM: https://www.sitepoint.com/webgpu-vs-webasm-transformers-js/
