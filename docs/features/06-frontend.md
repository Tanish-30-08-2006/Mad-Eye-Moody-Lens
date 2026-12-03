# Area F: Web frontend and UX

The React app uses the current shared design system in `frontend/src/design/` and
`components/ui/`. The proposed scope below is followed by implementation status. The
client adaptation preserves the provider registry, stakeholder sign-in, audio workbench
and all five forensic utilities already on main.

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

**Status: built.** Up to 100 results live in IndexedDB with local thumbnails and SHA-256,
verdict/type/date filters, two-result comparison, per-entry deletion, export and private mode.
Both the older native history and the current native/external-provider localStorage format
migrate without changing scores, modality or video-frame evidence. Failed durable writes
leave the legacy copy intact. A blocked IndexedDB falls back to memory and says so.
Only selected provider metadata is saved; raw payloads, credentials and URL paths/queries
are excluded. Changed model revisions are flagged; users choose the original file again
for re-analysis because history does not retain media.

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

**Status: built on the current evidence UI.** The existing summary, evidence list,
heatmap method/target pickers and audio saliency remain. Image results add forensic-layer
overlays, opacity and strongest-cell controls, plus pointer/keyboard magnification.
Video results add seekable frame markers and face-track lanes. The current audio workbench
continues to own local waveform, spectrogram, selection and fine-scan workflows; saved or
linked audio results use the additional evidence viewer when that workbench is unavailable.
Optional panels fail independently. Canvas rendering remains on the main thread; moving
large image operations to a worker and dedicated lip-sync markers remain future work.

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

**Status: built, capability-gated.** `GET /features` must advertise a compatible
`browser_model`. The opt-in image panel then lazy-loads Transformers.js 4.3.2 and runs the
versioned q8 export with one WASM thread. Model files come from `/api/v1/web-models/` and
runtime assets from same-origin `/ort/`; the file stays in the browser. The 95.4 MB model is
cached by URL. nginx and Vercel permit WASM compilation without permitting JavaScript eval.
Unit tests cover invalid scores, label mapping, stale results and errors. A real-model
browser smoke check is run locally; CI uses synthetic detector fixtures and mocked browser
inference. The result is explicitly provisional, not a full forensic analysis.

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

**Status: accessibility checks and focus handling built.** The new verdict receives
keyboard focus with a readable score description. Charts have text alternatives, reduced
motion is respected, and Vitest checks the current design-token contrast. Playwright runs
axe against the home page and analysis/history views on the local API stack. English-only
copy is retained; internationalisation is outside this adaptation.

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

**Status: built.** The existing branded manifest adds a file share target. The production
service worker caches only hashed assets and the offline page, never API responses or media.
Shared files stay in memory behind a one-use ticket for up to 60 seconds and are preselected,
never automatically submitted. Browser tests cover multipart share handoff and offline reload;
Android's operating-system share sheet still needs device validation.

---

## F6. Admin dashboard

**Status: not included.** It needs a platform-administrator role, which the team's sign-in does not define. Operators use Prometheus and the command-line scripts.

## Sources

1. Transformers.js WebGPU guide: https://huggingface.co/docs/transformers.js/guides/webgpu · WebGPU vs WASM: https://www.sitepoint.com/webgpu-vs-webasm-transformers-js/
