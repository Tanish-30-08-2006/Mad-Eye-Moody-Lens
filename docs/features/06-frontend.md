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

**Status: not built (design only).** The web app keeps the earlier history: up to 20 recent results in `localStorage` (`components/History.tsx`), with no thumbnails, filters or comparison.
- **Backend support that is built:** `GET /models` reports each model's pinned `revision` (API 1.4, additive), so a later history view can flag results made with older models.
- **Still to do:** the IndexedDB store, filters, compare view, private mode, and their tests.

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

**Status: partly built.** The result card (`components/ResultCard.tsx`) now shows:
- the **"Why this verdict"** list (B3 `summary[]`) and the **independent evidence** list (area A `evidence[]`) with direction as colour + shape + text (`components/EvidencePanel.tsx`);
- **heatmap pickers**: face model or whole-image model, and Grad-CAM / Grad-CAM++ / Eigen-CAM, listing only the variants the server stored, plus the **low-faithfulness** warning (B1, `components/HeatmapPanel.tsx`);
- the **audio saliency grid** for audio results (B2, `components/AudioSaliencyPanel.tsx`), instead of the face heatmap panel;
- how the overall score was formed (`details.aggregation`, A5) and a note when the checks disagree (`models_agree`).

**Not built:** forensic layer overlays (ELA, noise, spectrum from `GET /analyses/{id}/forensics`), opacity slider and magnifier, the video frame scrubber, face-track and lip-sync lanes, and the audio waveform view. Those API responses exist; no screen uses them yet.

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

**Status: backend built; web app panel not built.**
- **Built (backend):**
  - `python -m scripts.export_onnx --only image --web <dir>` writes a browser-compatible int8 copy in Transformers.js' layout, versioned by the model's SHA-256 prefix, plus `web.json`;
  - the API serves the files at `/api/v1/web-models/` (`MML_WEB_MODELS_DIR`) with `Cache-Control: public, max-age=86400`;
  - `GET /features` reports `browser_model` (API 1.8), only when the export matches the served model;
  - tests: the F3 cases in `tests/test_onnx_runtime.py` (export layout, no `ConvInteger`, serving).
- **Not built:** the "check on this device" panel in the web app, the Transformers.js dependency, and the browser parity check. The frontend has the `BrowserModel` type only.
- **When the panel is built:** the Vercel and nginx CSP must add `'wasm-unsafe-eval'` and serve the ONNX Runtime WASM files from the same origin, never a CDN.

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

**Status: not built as a feature.** i18n was dropped by team decision (English only). What exists comes from the team's redesign: verdict badges pair colour, shape and text; the result card is `aria-live`; heatmaps have descriptive `alt` text. The new panels in this pull request follow the same rules (labelled grids, text alternatives, no colour-only signals).
- **Still to do:** an axe-core check in CI, focus management on new results, a table alternative for every chart, and an automated contrast test.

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

**Status: not built (design only).** The app ships a basic `site.webmanifest` from the team's redesign; there is no service worker, offline page or share target.

---

## F6. Admin dashboard

**Status: not included.** It needs a platform-administrator role, which the team's sign-in does not define. Operators use Prometheus and the command-line scripts.

## Sources

1. Transformers.js WebGPU guide: https://huggingface.co/docs/transformers.js/guides/webgpu · WebGPU vs WASM: https://www.sitepoint.com/webgpu-vs-webasm-transformers-js/
