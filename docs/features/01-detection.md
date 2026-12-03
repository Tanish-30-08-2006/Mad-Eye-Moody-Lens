# Area A: Detection depth (new evidence sources)

Today every verdict comes from three neural classifiers (Swin image, EfficientNet-B0 face, wav2vec2 audio). Deepfake-Eval-2024, built from deepfakes that circulated in 2024, found that open-source detectors lose roughly **45–50 % AUC** compared with older academic benchmarks (image −45 %, audio −48 %, video −50 %) [1]. The features in this area add **independent kinds of evidence** that fail in different ways from a single classifier:

- **Provenance** (A1): signed records of where a file came from.
- **Watermarks** (A2): marks some generators embed on purpose.
- **Signal forensics** (A3, A4): classical, no learning involved.
- **More detectors** (A5, A6): a second model per modality.
- **Temporal, audio-visual and physiological cues** (A7–A9).

## Cross-cutting design: `evidence[]` next to `scores[]`

The contract fixes `scores[].task` to three strings, and the verdict is the **max over scores** (CLAUDE.md). Adding new task strings would change the verdict maths and could break the frontend's handling of `task`. So every feature in this area reports into a **new optional field**:

```jsonc
// AnalysisResult (additive; bump API_VERSION, mirror in frontend/src/api/client.ts)
"evidence": [
  {
    "kind": "c2pa" | "watermark" | "ela" | "noise_residual" | "spectrum" | "jpeg" | "metadata"
          | "container" | "detector" | "temporal" | "lip_sync" | "rppg" | "known_match",
    "source": "c2pa-python 0.x" ,          // tool or model id + version, for reproducibility
    "summary": "Content Credentials: signed by <issuer>; generator claims an AI tool.",
    "strength": "strong" | "moderate" | "weak" | "none",
    "direction": "fake" | "real" | "neutral",
    "score": 0.0-1.0 | null,               // only when the signal is a calibrated probability
    "details": { ... }                     // kind-specific, never pixels, never raw EXIF
  }
]
```

- **Verdict policy is a design-doc decision.** Recommended default: evidence is *shown* but does **not** change the verdict, except two deterministic cases:
  - a **valid C2PA manifest** that declares generative AI (`c2pa.actions` with a `digitalSourceType` of `trainedAlgorithmicMedia`);
  - a **decoded known watermark** (A2).
  Either one sets the verdict to `likely_fake` and records why. Put the policy in `MML_EVIDENCE_POLICY=display|provenance_override` so the benchmark (C1) can compare both.
- **Code layout.** Each extractor is a class in `backend/app/forensics/<name>.py` implementing `EvidenceExtractor.run(media_path, kind) -> list[Evidence]`, registered like detectors (`app/forensics/registry.py`).
- **Where extractors run.** Classical extractors are cheap, so they run on the **fast worker** after the model scores. None loads PyTorch unless stated.
- **Contract checks.** `check_parity` gains the `evidence.kind` enum.

---

## A1. C2PA Content Credentials verification

| | |
|---|---|
| Priority | **Must** |
| Effort | S (1 person-week) |
| Estimated lines | backend 450 · frontend 350 · tests 400 → **~1.2k** |
| New dependency | `c2pa-python` (binding of the Rust `c2pa-rs`; Python ≥ 3.10) [2]. Check the licence on PyPI before pinning |
| Constraints | No model, CPU-trivial, no training. Privacy: keep only issuer, claim generator and validation status; never store the full manifest (it can hold names and locations) |

**What it does.** It reads and cryptographically validates a file's C2PA manifest, which Adobe, OpenAI, Google and camera makers attach to media. It reports:
- whether a manifest exists;
- whether its signature and hash binding are valid;
- who signed it;
- what the "actions" claim, e.g. "created with a generative AI tool" or "edited in Photoshop".

**Why it matters.** It is the only evidence in the system that can be *certain* rather than probabilistic, and it is exactly the machine-readable marking the EU AI Act's Article 50 pushes generators towards (in force since 2 August 2026) [3]. Its absence means nothing, because most platforms strip metadata. The UI must say so.

**Design**
- `app/forensics/c2pa_check.py` calls `c2pa.Reader` on the upload path, inside the worker, and maps the validation status to:
  - `strength=strong` when the manifest is valid and declares AI;
  - `moderate` when it is valid without an AI claim;
  - `weak` when it is present but invalid, which is a tampering signal.
- Supported for JPEG, PNG, WebP, MP4, MOV, WAV and MP3 (whatever `c2pa-rs` supports).
- **Trust list.** Validate against the C2PA trust list; show "signed by an unknown issuer" otherwise.
- **UI.** A "Content Credentials" row on the result card, showing the issuer, a claim summary and a link to contentcredentials.org/verify for the user's own check.

**Tests**
- Fixture files:
  - a signed sample from the C2PA public test assets;
  - the same file with one byte flipped, expected to come back invalid;
  - a stripped copy, expected to report no manifest.
- Assert no manifest JSON is persisted (scan the DB row and the heatmap store).

**Risks.** Manifests survive only lossless paths. Telegram, WhatsApp and most social platforms recompress files, so the bot and the extension will rarely see one.

---

## A2. Invisible watermark detection (image + audio)

| | |
|---|---|
| Priority | **Should** |
| Effort | M (2 person-weeks) |
| Estimated lines | backend 700 · frontend 250 · tests 500 → **~1.45k** |
| New dependencies | `invisible-watermark` (`imwatermark`: DWT-DCT decoder); `audioseal` (Meta), with pretrained detector `audioseal_detector_16bits` [4]. Verify both licences: a community ONNX port says AudioSeal was relicensed to MIT in April 2024 |
| Constraints | AudioSeal is a pretrained detector, so no training. Small (tens of MB), CPU-friendly. Load it in `worker-fast` only after re-checking the 2.5 GB budget |

**What it does**
- **Image.** Decodes the fixed DWT-DCT watermark that Stable Diffusion XL pipelines embed by default (`diffusers` `StableDiffusionXLWatermarker`, a fixed bit message) [5]. If the decoded bits match the published SDXL message within a Hamming-distance threshold, that is strong evidence the image came from an unmodified SDXL pipeline.
- **Audio.** Runs AudioSeal's detector. It returns a per-sample probability that a watermark is present, plus the 16-bit message, so it can localise watermarked spans [4].

**Why it matters.** It is deterministic and explainable ("this image carries the SDXL watermark"). It also costs almost nothing.

**Design**
- `app/forensics/watermark_image.py`:
  - decode in bits mode with the message length of the SDXL constant (take it from the diffusers source and pin it in a test);
  - report the Hamming distance;
  - treat **no match** as `strength=none`, never as evidence of "real".
- `app/forensics/watermark_audio.py`:
  - run AudioSeal on the same 16 kHz mono waveform the audio pipeline already builds;
  - output `segments[]`-style spans that the timeline UI can shade.
- **SynthID.** Google opened SynthID Detector to the public on 7 October 2026 for images, video and audio [6]. It has no public API, so add a **"check on SynthID" deep link** in the UI and no server-side call, which keeps media off third-party servers.

**Tests**
- Generate a watermarked PNG with `imwatermark`'s encoder using the SDXL message, then:
  - expect a match on the original;
  - expect no match after a JPEG q=60 re-save and after a 50 % resize (this documents the watermark's fragility);
  - expect no match on a clean image.
- Embed an AudioSeal watermark with its generator in a test, then detect it.

**Risks.** Watermarks are removed by resizing, cropping and recompression [5]. Only some generators use them. Never present "no watermark" as reassurance.

---

## A3. Classical image forensics suite

| | |
|---|---|
| Priority | **Should** |
| Effort | L (3–4 person-weeks) |
| Estimated lines | backend 2,200 · frontend 900 · tests 1,400 → **~4.5k** |
| New dependencies | None beyond NumPy, OpenCV and Pillow (already installed) |
| Constraints | No learning, CPU only, milliseconds to a second per image. Outputs are **maps of numbers** like Grad-CAM, never pixels (privacy rule) |

**Techniques**, each its own extractor:

| Extractor | Signal | Output |
|---|---|---|
| **Error Level Analysis** (`ela.py`) | Re-save at a known JPEG quality, then take the per-block difference. Spliced regions recompress differently | Coarse 32×32 grid of error levels, plus a block-variance statistic |
| **Noise residual** (`noise_residual.py`) | Denoise (wavelet or median), subtract, and measure local residual variance. Generated or pasted areas have inconsistent sensor noise | Residual-variance grid plus an inconsistency score (max/median ratio) |
| **Frequency spectrum** (`spectrum.py`) | 2-D FFT of the high-pass residual, azimuthally averaged. GAN and diffusion up-sampling leaves periodic peaks and an abnormal high-frequency tail | 1-D radial spectrum (≈ 64 numbers) plus a peak-prominence score |
| **JPEG analysis** (`jpeg.py`) | Quantisation tables (camera vs editor vs library defaults), double-compression histogram periodicity, chroma subsampling | Table fingerprint class plus a double-compression likelihood |

**Design**
- Every extractor returns `Evidence` with `score=null`: these are **indicators, not calibrated probabilities**, until C2 calibrates them on the benchmark.
- **UI.** A "Forensic layers" panel (built in F2) that overlays the grids on the user's **local** copy of the file, exactly as the Grad-CAM overlay works today.
- **Settings:** `MML_FORENSICS_ENABLED` (a list of extractors), `MML_ELA_QUALITY=90`, `MML_FORENSICS_GRID=32`.

**Tests**
- Synthetic fixtures generated in the test:
  - a copy-move splice: ELA and the residual must peak inside the pasted box;
  - an image up-sampled ×2 with nearest neighbour: the spectrum peak must be at the expected frequency;
  - double-JPEG vs single-JPEG histograms.
- Property test (Hypothesis): every grid is finite, the right shape, and the same input gives the same output.

**Risks**
- High false-alarm rates on heavily edited but authentic photos.
- **Show as "areas to inspect", never as a verdict.**
- The benchmark (C1) must measure each indicator's AUC before the UI ranks them.

---

## A4. Metadata and container forensics

| | |
|---|---|
| Priority | **Should** |
| Effort | M (2 person-weeks) |
| Estimated lines | backend 900 · frontend 400 · tests 700 → **~2.0k** |
| New dependencies | None (Pillow EXIF, `ffprobe` already present) |
| Constraints | **Privacy-critical.** The rules forbid storing EXIF, so read it **in memory in the worker** and persist only derived booleans and categories |

**Signals (derived flags only)**
- **Image:**
  - camera make/model present yes/no;
  - the software tag matches a known generator or editor list (e.g. "Adobe Firefly", "DALL·E", "Midjourney", "ComfyUI");
  - PNG text chunks with generation parameters (Stable Diffusion WebUI writes `parameters`; ComfyUI writes `prompt`/`workflow` JSON). Report **that** they exist and the tool name, never the prompt text;
  - timestamps internally inconsistent (DateTimeOriginal later than ModifyDate);
  - thumbnail mismatched with the main image (EXIF thumbnail hash differs strongly, i.e. the file was edited after capture).
- **Video/audio:**
  - container `encoder` and `handler_name` tags (e.g. `Lavf` means re-encoded with ffmpeg, not a phone);
  - codec-profile and GOP-structure anomalies;
  - an audio track with an unusual sample rate (16/22.05/24 kHz is typical of TTS);
  - creation time missing.

**Design**
- `app/forensics/metadata.py` and `container.py`.
- The list of known generators, editors and TTS sample rates lives in `app/forensics/data/generators.json` (read by `known_tools.py`), so it can be updated without code changes.
- Generation-parameter chunks are a **strong** signal (they are rarely added by hand); everything else is weak.

**Tests**
- Fixture PNG with an SD-WebUI `parameters` chunk → strong evidence, and the prompt text is absent from the stored result.
- Phone-like JPEG with EXIF → camera flag set.
- MP4 with a `Lavf` encoder → re-encoded flag.
- A privacy test greps the DB row and logs for the fixture's EXIF strings.

---

## A5. Detector ensemble framework + second image detector (UnivFD)

| | |
|---|---|
| Priority | **Should** |
| Effort | L (3 person-weeks) |
| Estimated lines | backend 1,500 · frontend 500 · tests 1,200 → **~3.2k** |
| New dependency | UnivFD: a frozen CLIP ViT-L/14 backbone plus the authors' released linear head `fc_weights.pth` [7]. **Pretrained-only holds:** the team trains nothing. Check the repo licence |
| Constraints | **Memory.** CLIP ViT-L/14 is ~0.9 GB in fp32, beyond worker-fast's budget. Options: a third worker `worker-image2` (adds ~1.2 GB on the 8 GB laptop, leaving ≈ 1.5 GB headroom), or the int8 ONNX version from D1. Re-check design doc Section 11 |

**What it does**
- Introduces `scores[]` entries from **more than one model per task**: here, the existing `ai_generated_image` model (Swin) plus UnivFD under the same task string.
- Aggregation becomes pluggable (`MML_AGGREGATION=max|weighted|mean_logit|rank`). The existing open item "max vs weighted" (CLAUDE.md) gets settled with data from C1.
- UnivFD was chosen because its features generalise across generators better than a classifier trained on one family [7]. Newer methods (B-Free, CVPR 2025; AIDE) report stronger generalisation on recent diffusion models, with code public [8]. Evaluate them in C1 as candidates through the "Changing a model" procedure in CLAUDE.md.

**Design**
- `app/detectors/univfd.py` implements the existing `Detector` interface, including the label-map self-check: an inverted head must leave `loaded=false`.
- `app/services/aggregate.py`:
  - one function per strategy;
  - the verdict bands are unchanged;
  - `details.models_agree: bool` (additive) feeds the UI's disagreement warning.
- **UI.** When models disagree by more than 0.3, show "The models disagree; treat this as uncertain", per model.
- `GET /models` already lists models, so a second image model appears automatically.

**Tests**
- Stub detectors with fixed scores for each aggregation strategy, with a table-driven expected verdict.
- Label-map self-check refusal.
- Contract: `scores[]` may contain two entries with the same task; the frontend renders both.

**Status: framework built; UnivFD not added.**
- **Code.** `backend/app/services/aggregate.py` holds one function per strategy: `max` (default), `weighted` and `mean_logit` (weighted mean in log-odds, so a confident check outweighs an unsure one). `MML_AGGREGATION` selects one; the bands are unchanged.
- **Contract (API 1.4, additive):**
  - `details.aggregation` names the strategy;
  - `details.models_agree` is false when checks are more than 0.3 apart (absent with one check);
  - `GET /features` reports the server's `aggregation`.
  - The result card names the rule ("overall = pooled score") and warns when the checks disagree. The `models.disagree` summary line describes how the strategy treats disagreement.
- **Benchmark.** `python -m bench --target pipeline-image --compare-aggregations` scores each sample once and re-aggregates the stored per-check scores under every strategy. It reports the **false-alarm rate on real photos with faces**, the number that decides the CLAUDE.md open item.
- **Deviations, and why:**
  - **No UnivFD.** CLIP ViT-L/14 is ~0.9 GB fp32, beyond `worker-fast`'s budget. It needs D1 (int8) or a third worker after a Section 11 re-check, plus a licence check, so it waits.
  - **No `rank`.** It needs each model's score distribution on real media, a C1 output that doesn't exist yet.

---

## A6. Second audio anti-spoofing model (AASIST)

| | |
|---|---|
| Priority | **Could** |
| Effort | M (1.5 person-weeks) |
| Estimated lines | backend 700 · frontend 200 · tests 500 → **~1.4k** |
| New dependency | AASIST or AASIST-L pretrained on ASVspoof 2019 LA (clovaai, MIT); 0.83 % / 0.99 % EER on that set, and AASIST-L has only ~85k parameters [9] |
| Constraints | AASIST-L is tiny, so the memory budget is a non-issue. It needs raw waveform windows (~4 s at 16 kHz), which matches the existing 4 s windows |

**Why.** wav2vec2 and AASIST use different input representations (self-supervised features vs spectro-temporal graph attention). Their errors are partly independent, which is the case where ensembling helps. AASIST's EER on ASVspoof is from a 2019 lab dataset; expect large drops in the wild [1]. C1 must measure it on In-the-Wild/Deepfake-Eval audio before it can influence any verdict.

**Design.** `app/detectors/aasist.py` scores the same windows, so per-window `segments[]` from both models can be drawn as two lanes in the audio timeline (B2).

**Status: built; off by default (`MML_AASIST_ENABLED=false`) until C1 measures it.**
- **Model.** Full AASIST (not AASIST-L): upstream `models/weights/AASIST.pth`, 1.3 MB, MIT. The network code is vendored verbatim in `app/detectors/aasist_net.py` (NAVER copyright header kept). The architecture config is embedded in code, so the only downloaded input is the weights file, pinned by SHA-256 (`MML_AASIST_SHA256`) and loaded with `weights_only=True`.
- **Fetching.** `python -m scripts.download_models --aasist [--extras-only]` writes to `MML_WEIGHTS_DIR` (Docker: `/models/weights`) and refuses a file that misses the pin.
- **Labels.** Upstream trains with bonafide = 1, spoof = 0, so P(fake) = softmax[0]. That is declared and run through `check_label_map`.
- **Windows.** 4.04 s (64,600 samples, upstream's evaluation length). Unlike the primary model, a short tail is not scored on its own: the last window is the clip's final 4.04 s. Tiling a 0.7 s tail to 4 s, as upstream's padding would, scored a real speaker at 0.999.
- **Ensemble.** A second `synthetic_speech` entry in `scores[]` (audio and the video soundtrack), combined by `MML_AGGREGATION`. `details.models_agree` reports disagreement. If AASIST is not loaded or fails, the primary result stands alone. It never blocks `/ready` (not in `QUEUE_MODELS`). `/models` lists `aasist` (API 1.9) only when a worker reports it. The D2 cache fingerprint includes it.
- **First check (not a benchmark).** macOS `say` TTS scored 0.98 / 0.80 per window, so the direction is right. A real broadcast speaker (SyncNet's demo clip) scored 0.96 in its first window: an out-of-domain false alarm, as [1] predicts for a 2019 lab dataset. With max aggregation this can raise false alarms on real speech. Hence off by default; turn it on only after C1 on In-the-Wild audio, and consider `MML_AGGREGATION=weighted`.
- **Not done.** Two lanes in the audio timeline: the second score appears in "Individual checks" (named by `OPTIONAL_MODELS` in `models.ts`), not as a second lane.
- **Tests.** `tests/test_aasist.py` (12): random-weight load, pin refusal, padding and windows, log-odds, the ensemble and failure paths, readiness, `/models`, cache. With the real weights present: they load, and the embedded config equals upstream's `AASIST.conf`.

---

## A7. Video temporal consistency + face tracking

| | |
|---|---|
| Priority | **Should** |
| Effort | L (3–4 person-weeks) |
| Estimated lines | backend 1,800 · frontend 700 · tests 1,200 → **~3.7k** |
| New dependencies | None required (OpenCV trackers); optional lightweight face-embedding model for identity (pretrained ArcFace-style ONNX). Check its licence |
| Constraints | Must keep progress semantics (CLAUDE.md rule 6): 0→1 over sampled frames only. New work happens in the existing frame loop or in the `finalising` stage |

**What it does**
- **Face tracks.** Associates the face boxes across the 24 sampled frames (IoU plus optional embedding similarity), so a video with three people yields three tracks. Each track gets its own score curve, instead of all faces being pooled.
- **Temporal indicators** per track:
  - score volatility (std of frame scores);
  - flicker (sudden jumps between adjacent samples);
  - identity drift (embedding distance between the first and last frames: face swaps sometimes drift);
  - box-jitter statistics.
- **Additive `details`:** `tracks: [{track_id, frames, mean, max, volatility}]`, plus evidence entries of kind `temporal`.

**Why.** Frame-wise classifiers ignore time, and much of the deepfake literature (and the DeepfakeBench taxonomy of spatial vs temporal detectors) treats temporal inconsistency as a separate cue [10].

**Tests**
- Synthetic video (generated with OpenCV in the test) with two moving rectangles carrying face-like crops: 2 tracks.
- A stub that returns alternating scores: high volatility.
- Progress still ends at 1.0 before `stage=audio`.

**Status: built**, without the identity model.
- **Code.** `backend/app/forensics/temporal.py` holds the tracker and indicators. It is pure Python and runs in microseconds on the frame scores already computed. The video pipeline calls it in `stage=finalising`, so the progress semantics are unchanged.
- **Tracks.** Greedy one-to-one IoU association, best overlap first (`MML_TRACK_MIN_IOU=0.3`). A track stays open across frames where Haar missed the face. Tracks seen only once are dropped (usually cropper false positives). The longest `MML_TEMPORAL_MAX_TRACKS` are kept and numbered by first appearance.
- **Contract (API 1.3, additive).** `details.tracks: FaceTrack[]` with `track_id, frames, start_s, end_s, mean, max, volatility, flicker, max_jump, box_jitter, points[]`. Evidence of kind `temporal` has `details.check` set to one of:
  - `flicker`: mean |Δp| between consecutive observations ≥ `MML_TEMPORAL_FLICKER_THRESHOLD`;
  - `track_gap`: one face's mean score is ≥ `MML_TEMPORAL_TRACK_GAP` above the next face's;
  - `steady` or `insufficient`: strength `none`.
- **Summary lines (B3):** `temporal.flicker` and `temporal.one_face`. **UI (F2):** one lane per face in the video viewer when more than one face was followed.
- **Deviations, and why:**
  - **Flicker, not volatility, is judged.** A smooth trend (someone turning towards the camera) has a high standard deviation but no frame-to-frame jumps. Volatility, max jump and box jitter are reported for the viewer and the benchmark, not judged.
  - **No identity drift.** It needs a face-embedding model, which means a licence check and a memory-budget re-check. A face that moves far between two samples (24 samples of a long video are seconds apart) starts a new track.
  - **Unit tests use synthetic `FrameFaces`, not an OpenCV video.** Haar never fires on drawn rectangles. The API tests replace the stub video detector's frames instead (`tests/test_temporal.py`).
  - Thresholds are placeholders between the synthetic cases (smooth trend ≈ 0.06, on/off swap 0.6, two faces 0.8 vs 0.2). C1 must re-set them on FF++ / Celeb-DF before the evidence is trusted.

---

## A8. Audio-visual lip-sync check

| | |
|---|---|
| Priority | **Could** (strong demo value) |
| Effort | L (3 person-weeks) |
| Estimated lines | backend 1,200 · frontend 400 · tests 800 → **~2.4k** |
| New dependency | SyncNet (Chung & Zisserman, "Out of time"); the maintained `syncnet-python` package (MIT) needs the pretrained `syncnet_v2` and S3FD weights [11] |
| Constraints | Needs **contiguous** frames around speech (≈ 0.2–1 s windows), not the 24 evenly spaced samples. Budget: sample N short clips instead of the whole video. It runs only when the video has a usable soundtrack (`audio_checked`) |

**What it does.** For a few speech segments (found with a simple energy VAD on the audio already extracted), it crops the mouth region across ~25 consecutive frames and computes SyncNet's audio-visual offset and confidence. Low confidence, or a large offset, on talking-head content is a cue for lip-sync deepfakes such as Wav2Lip-style edits.

**Important.** SyncNet measures synchronisation; it is **not** a real/fake classifier [11]. Its output is evidence (`kind=lip_sync`, with offset in frames and confidence). The decision threshold must come from C1 measurements, not from blog defaults.

**Tests.** A clip whose audio is shifted by 0.5 s against a known-good clip: the offset must be detected. The extractor is skipped without a face or without audio.

**Status: built; off by default (`MML_SYNCNET_ENABLED=false`). Display-only evidence, never `strong`.**
- **Model.** Upstream `syncnet_v2.model` (55 MB, MIT repository). VGG publishes it over plain HTTP only, so the SHA-256 pin (`MML_SYNCNET_SHA256`) is what protects it: checked by `download_models --syncnet` and at every load. The network is vendored verbatim in `app/detectors/syncnet_net.py`.
- **Method.** `app/forensics/lip_sync.py` follows upstream `SyncNetInstance.evaluate` step by step: 25 fps 224×224 crops, `python_speech_features` MFCCs (new dependency, MIT, 0.6), 5-frame clips, ±15-frame search, `conf = median − min`.
- **Parity.** On upstream's own `example.avi` the port gives offset 3, min dist 5.35, confidence 10.05. Upstream's README: 3 / 5.353 / 10.021.
- **Differences, on purpose.**
  - No S3FD (90 MB): the project's Haar cascade finds the face on every 10th frame. A steady face is required, then the median box is cropped with upstream's 0.4 crop scale.
  - Instead of a VAD over the whole video, one `MML_LIP_SYNC_WINDOW_S` (4 s) window from the middle is scored. ~2 s of CPU on the video worker.
- **Judgement.** Confidence ≥ `MML_LIP_SYNC_CONF_OK` (3.0):
  - offset within `MML_LIP_SYNC_MAX_OFFSET` (6 frames, 240 ms) → weak "real";
  - otherwise weak "fake", with the summary noting that a badly muxed file can do this too.
  - Low confidence → inconclusive.
  - Gates (shorter than 3 s, no steady face, no soundtrack) give a plain "skipped: …" line.
  - These thresholds are starting points; C1 sets them.
- **Controls (real weights).** Audio delayed 0.5 s → offset −9, confidence 9.5 → weak "fake". Reversed audio → confidence 0.87 → inconclusive.
- **Privacy.** Crops and audio stay in memory; only numbers are kept.
- **Tests.** `tests/test_lip_sync.py` (15): upstream parity, shifted and reversed controls, the full extractor on the demo clip (with the real weights present), and in CI, random-weight paths, the pin, crop geometry, judgements and gates.

---

## A9. Physiological signal (rPPG): experimental

| | |
|---|---|
| Priority | **Could / research spike** |
| Effort | M (2 person-weeks, time-boxed) |
| Estimated lines | backend 1,000 · frontend 400 · tests 700 → **~2.1k** |
| New dependency | `pyVHR` (`pyvhr-cpu` on PyPI) [12]. **Its licence is GPL-3.0:** linking it makes the backend's distribution subject to the GPL. Fine for coursework; decide consciously, or re-implement the classical CHROM/POS methods yourself (≈ 300 lines, no dependency) |

**What it does.** Real faces show tiny periodic colour changes from blood flow. Remote photoplethysmography (CHROM, POS) recovers a pulse-like signal from skin regions. Face swaps often lack a coherent signal, or show signals that differ between cheek regions. Intel's FakeCatcher is the best-known product built on this idea but is proprietary; pyVHR includes a deepfake case study [12].

**Constraints.**
- Needs ≥ 10 s of **contiguous** frames at ≥ 15 fps with a stable face, so it doesn't fit the 24-sample design. Run it as an **optional** second pass, only for videos that meet the requirements.
- Compression destroys the signal, so it will often be inconclusive. Label it "experimental" in the UI.

**Deliverable.** A spike report: signal-quality metrics, its AUC on FF++ and Celeb-DF subsets (from C1), and a keep or drop decision.

**Status: built as an experimental extractor; the spike report is pending datasets.**
- **Code.** `app/forensics/rppg.py`: POS (Wang et al. 2017) and CHROM (de Haan & Jeanne 2013) **re-implemented in NumPy**, with no pyVHR, so no GPL. It's the `rppg` extractor, last in `MML_FORENSICS_ENABLED`.
- **Method:**
  - Gate: ≥ 10 s at ≥ 15 fps with one steady face (Haar every 15 frames; the face centre must move < 10 % of its size).
  - A 15 s window from the middle of the video, three skin regions (forehead and both cheeks), mean RGB per frame.
  - POS per region, zero-phase FFT band-pass 0.7–4 Hz, then pulse rate and de Haan SNR per region.
  - A CHROM cross-check on the pooled signal.
- **Findings** (never strong, never a score, display-only):
  - Regions agree (spread ≤ 6 bpm, POS ≈ CHROM): weak **real**.
  - Clear regions disagree by ≥ 12 bpm: weak **fake**.
  - No clear pulse: neutral **inconclusive**, because compression destroys the signal.
  - A video that fails the gate gets a neutral "skipped" finding that says why.

  Every summary says "experimental", and the web app labels it "Pulse signal (experimental)".
- **Thresholds** sit between synthetic cases. The keep-or-drop decision needs `python -m bench --target rppg --data <FF++ / Celeb-DF>`; the C1 runner scores it with the ordinal strength fallback.
- **Tests.** `tests/test_rppg.py` (18 tests) covers:
  - POS and CHROM recovering 55, 72 and 110 bpm;
  - noise staying below the SNR threshold;
  - the three judgements on synthetic lossless (FFV1) videos;
  - the gates (too short, too few fps, no face, moving face), never strong, and registry isolation.

---

## Sources

1. Deepfake-Eval-2024 (arXiv 2503.02857): https://arxiv.org/html/2503.02857v4 · dataset: https://github.com/nuriachandra/Deepfake-Eval-2024
2. c2pa-python: https://github.com/contentauth/c2pa-python · docs: https://opensource.contentauthenticity.org/docs/c2pa-python/
3. EU AI Act Article 50 guide: https://artificialintelligenceact.eu/?p=6131 · CSA research note: https://labs.cloudsecurityalliance.org/wp-content/uploads/2026/07/CSA_research_note_eu_ai_act_article_50_transparency_20260729-csa-styled-1.pdf
4. AudioSeal paper: https://arxiv.org/pdf/2401.17264.pdf · PyPI: https://pypi.org/project/audioseal/ · ONNX port (licence note): https://huggingface.co/synath/audioseal-onnx
5. SDXL watermarker (diffusers): https://huggingface.co/svjack/diffusers-sdxl-controlnet/blob/43b7e9254e36a5e9d5712edafe059fb656d60a91/src/diffusers/pipelines/stable_diffusion_xl/watermark.py · decoder test: https://tests.qodo.ai/repos/stability-ai/stablediffusion/test/6618 · robustness limits (InvisMark): https://arxiv.org/pdf/2411.07795
6. SynthID Detector public launch: https://petapixel.com/2026/10/08/googles-synthid-ai-detector-is-now-freely-available-to-everyone/ · https://www.eweek.com/news/googles-synthid-detector-goes-public-with-openai-and-nvidia-support/
7. UnivFD (UniversalFakeDetect): https://awesome.ecosyste.ms/projects/github.com%2Fwisconsinaivision%2Funiversalfakedetect · CLIP-based follow-up: https://arxiv.org/html/2312.00195v2
8. B-Free (CVPR 2025): https://openaccess.thecvf.com/content/CVPR2025/papers/Guillaro_A_Bias-Free_Training_Paradigm_for_More_General_AI-generated_Image_Detection_CVPR_2025_paper.pdf · comparison incl. AIDE: https://arxiv.org/pdf/2512.12982
9. AASIST: https://github.com/clovaai/aasist · HF port: https://huggingface.co/SpeechAntiSpoofingBenchmarks/AASIST-L
10. DeepfakeBench (NeurIPS 2023): https://arxiv.org/pdf/2307.01426
11. syncnet-python: https://pypi.org/project/syncnet-python · explainer: https://towardsdatascience.com/syncnet-paper-easily-explained/
12. pyVHR (PeerJ CS): https://peerj.com/articles/cs-929 · rPPG deepfake paper: https://air.unimi.it/bitstream/2434/930968/2/ICIAP2021___DeepFake_detection.pdf
