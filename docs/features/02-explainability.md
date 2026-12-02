# Area B: Explainability and reporting

original shipped Grad-CAM for the **face model only** (`GET /api/v1/analyses/{id}/explanation`, attention values plus a box, no pixels). This area extends explanations to every modality, and turns a result into something a user can act on and share.

All explanation features keep the existing privacy rule: **the server returns numbers (maps, curves, boxes); the browser draws them over the user's own local file.**

---

## B1. Multi-method CAMs, plus explanations for the image model

| | |
|---|---|
| Priority | **Must** |
| Effort | M (2 person-weeks) |
| Estimated lines | backend 900 · frontend 600 · tests 700 → **~2.2k** |
| New dependency | `grad-cam` (pytorch-grad-cam, MIT) [1] |
| Constraints | Runs in the workers during `stage=finalising`. ScoreCAM and AblationCAM need many forward passes [1]: allow them only for images and ≤ 3 video frames (`MML_EXPLAIN_MAX_FRAMES` already exists) |

**What it does**
- Adds `method` to the explanation endpoint: `GET /analyses/{id}/explanation?method=gradcam|gradcampp|eigencam|scorecam`. The default stays `gradcam`, so the contract is unchanged.
- Extends explanations to the **Swin image model**. Swin has no class token: use the last block of the last stage (`model.layers[-1].blocks[-1].norm1`) with a reshape transform to a 7×7 grid [1].
- Adds a **faithfulness check** for each map, the "deletion" metric: mask the top-k % of cells and re-score. If the probability doesn't fall, the map is flagged as low-faithfulness and the UI says "this map may not reflect what the model used".

**Why.**
- Different CAM methods disagree. Showing two methods side by side, plus a faithfulness score, is more honest than a single heatmap.
- The deletion metric is a standard sanity check in the XAI literature.

**Design**
- `app/explain/` package with `cam.py`, `swin.py` (reshape transform), `faithfulness.py`.
- The heatmap store layout is unchanged (`explanations/<analysis_id>/`). Add `meta.json` fields `method`, `faithfulness`.

**Tests**
- Random-weight models (as `test_real_face_model.py` does) for each method:
  - output shape and finiteness;
  - same input gives the same output;
  - no pixel arrays in the stored files (assert the dtype and size limits).

---

## B2. Audio explanations

| | |
|---|---|
| Priority | **Should** |
| Effort | M (2 person-weeks) |
| Estimated lines | backend 600 · frontend 900 · tests 500 → **~2.0k** |
| New dependencies | None (librosa is already in the workers) |

**What it does**
- **Timeline.** The existing per-window `segments[]` drawn as a lane under a waveform in the UI. A second lane appears when A6 adds AASIST; a third shades AudioSeal watermark spans (A2).
- **Spectrogram saliency.** For the top-scoring windows, an occlusion map over a mel spectrogram, at 64 mel bands × N time frames: mask time-frequency patches and measure the score change. Return the coarse grid only, never audio.
- **Plain-language hints** from rules over the saliency mass, e.g. "Most of the evidence is above 4 kHz", which is typical of vocoder artefacts. These are templates, not an LLM.

**UI.** The browser computes the user's own spectrogram locally (Web Audio API `AnalyserNode` or an FFT in a worker) and overlays the returned grid. This matches the Grad-CAM privacy pattern.

---

## B3. Evidence summary ("why this verdict")

| | |
|---|---|
| Priority | **Must** (it ties areas A and B together) |
| Effort | M (1.5 person-weeks) |
| Estimated lines | backend 800 · frontend 700 · tests 600 → **~2.1k** |
| New dependencies | None. **Deliberately no LLM:** deterministic templates are reproducible, testable and can't hallucinate |

**What it does.** It builds an ordered list of short, plain-language statements from `scores[]`, `evidence[]` and `details`, each with its source. Example:

1. *Strong:* "Content Credentials say this image was created with a generative AI tool (signed by <issuer>)."
2. *Moderate:* "The image model rates it 0.91 likely AI-generated; a second model agrees (0.84)."
3. *Weak:* "Noise is inconsistent in one region (highlighted)."
4. *Not found:* "No known watermark was found. This does not mean the image is real."

**Design**
- `app/services/explain_text.py` holds templates keyed by evidence kind and strength, ordered strong → weak.
- **Contract.** New optional field `summary: [{text, strength, source}]`. The strings appear verbatim in the UI, so the CLAUDE.md rule applies: plain language, short, no internals.
- **i18n-ready.** Templates have ids, and the frontend can translate by id (F4).

**Tests**
- Snapshot tests for each evidence combination (table-driven).
- A rule test that every statement is ≤ 140 characters and contains no stack traces or file paths.

---

## B4. Forensic report export (PDF / JSON)

| | |
|---|---|
| Priority | **Should** |
| Effort | M (1.5 person-weeks) |
| Estimated lines | backend 300 · frontend 900 · tests 300 → **~1.5k** |
| New dependency | Frontend PDF generation (e.g. `pdf-lib` or `jspdf`; check licences), so the PDF is built **in the browser** |

**What it does.** "Download report" on the result card produces a PDF or JSON containing:
- the verdict, per-model scores, the evidence summary (B3) and model versions (ids plus pinned revisions from `/models`);
- the **SHA-256 of the file**, computed in the browser;
- the analysis id, the timestamp and the disclaimer;
- optionally, heatmap thumbnails rendered locally.

**Why in the browser.** Heatmaps are drawn over the user's local file. Generating the PDF on the server would require the server to hold pixels, which violates the privacy rules.

**Verification.** The JSON report includes `analysis_id`. A new endpoint, `GET /analyses/{id}/receipt`, returns an HMAC-signed summary (verdict, scores, model revisions, timestamp), so a third party can check the report wasn't edited within the 7-day retention window.

**Status: built**, JSON only.
- **Backend (API 1.3, additive):**
  - `GET /analyses/{id}/receipt` returns `Receipt`, signed with HMAC-SHA256 over canonical JSON of every field, including `algorithm` and `key_id`;
  - `POST /receipts/verify` returns `ReceiptCheck {valid, message}`; anything that isn't a receipt gets `valid: false`, and bodies over 64 KB get 413.
  - The key is `MML_RECEIPT_SECRET`, or one derived from `MML_CLIENT_HASH_SECRET` under a fixed label. `key_id` distinguishes a rotated key from a tampered receipt. Receipts are signed on request and never stored (`app/services/receipts.py`).
- **Web app.** "Download report (JSON)" on the result card (`components/ReportActions.tsx`, `lib/report.ts`): the result, the receipt, and the file's SHA-256 and size, computed in the browser. There is no file name. A new **Check a report** section (`components/ReportCheck.tsx`) asks three questions:
  - Is the receipt genuine? (The server answers.)
  - Does the report's visible result match its receipt?
  - Optionally: is a chosen file the one described? (It is hashed locally and never uploaded.)
- **CLI.** `mml check --report` writes the same report; `mml verify` runs the same checks (G5).
- **Deviations, and why:**
  - **A receipt stays verifiable after the 7 days.** Verification needs only the key, not the stored row. `GET …/receipt` is 404 once the result expires, so a report made later has no receipt and says so.
  - **The file hash is not signed.** The server never learns it: hashes are stored only for confirmed fakes (E5). The report notes this.
  - **The checker compares result and receipt.** A genuine receipt pasted next to an edited verdict is the one edit a signature alone can't reveal.
  - **No PDF yet.** It needs a PDF library (`pdf-lib` or `jspdf`) with a licence check, and drawing heatmap thumbnails. The JSON report carries everything a PDF would.
  - HMAC means only this server can verify. Ed25519 is the upgrade if offline verification becomes a requirement.

## Sources

1. pytorch-grad-cam (`grad-cam` on PyPI): https://pypi.org/project/grad-cam/1.3.3/ · docs: https://docsearch.algolia.com/mcp/docs/repo/jacobgil/pytorch-grad-cam
