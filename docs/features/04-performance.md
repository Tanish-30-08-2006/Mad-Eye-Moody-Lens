# Area D: CPU performance and memory

The hardware is fixed: **CPU only, an 8 GB laptop** (CLAUDE.md). The memory budget is already ≈ 5.2 GB. Every model added in area A competes for the same RAM, so this area creates the headroom that area A spends.

---

## D1. ONNX Runtime / OpenVINO export with int8 quantisation

| | |
|---|---|
| Priority | **Should** (do it before adding models in A5/A6) |
| Effort | L (3 person-weeks) |
| Estimated lines | export scripts 600 · runtime backend 800 · parity tests 900 → **~2.3k** |
| New dependencies | `optimum[onnxruntime]` (export and dynamic quantisation), `onnxruntime` (CPU) in the workers; optionally `optimum[openvino]` |
| Constraints | Quantisation is a **conversion** of pretrained weights, not training. It must be re-validated by C1 because accuracy can move |

**What it does**
- `scripts/export_onnx.py` exports each pinned model to ONNX through Optimum, then applies **dynamic int8 quantisation**. It needs no calibration data, and the CPU presets are `avx2`, `avx512` and `avx512_vnni` [1].
- `MML_RUNTIME=torch|onnx` selects the backend per worker. The `Detector` interface is unchanged.
- **Parity tests** run the same inputs through torch and ONNX and fail if max |Δp| > 0.02 or the verdict band changes on any fixture.
- **Measure, don't assume.** Report latency, peak RSS and accuracy with C1. Speed-ups vary with model and CPU, so put the measured numbers in the design doc, not blog figures.
- **Grad-CAM needs gradients** and stays on torch. A worker keeps the torch face model for the `finalising` stage only, or explanation runs on a separate queue.

**Payoff.** It lowers RAM, which makes room for UnivFD/AASIST (A5/A6) on the same laptop, and lowers video latency.

**Status: built; measured, and only partly adopted.**
- **Code:**
  - `scripts/export_onnx.py` exports each pinned model offline (Optimum for Swin and wav2vec2, `torch.onnx` for EfficientNet-B0), applies dynamic int8, and writes `manifest.json` (model id, revision, SHA-256 per file, quantisation).
  - `app/detectors/onnx.py` subclasses each detector and overrides only the scoring step. Before loading it checks the manifest's model and revision, the file's SHA-256 and the label map; a failure leaves `loaded=false`.
  - Selection is per model with `MML_ONNX_MODELS`. Face Grad-CAM and the Swin maps load torch lazily; the audio occlusion explanation runs on ONNX.
  - Results carry `+onnx-fp32` / `+onnx-int8` in their revision. The D2 cache fingerprint includes `MML_ONNX_MODELS` and the precision, so cached results never mix runtimes. (Added in round 14: until then, the revision tag alone did not keep the cache apart.)
- **Measured** on the laptop (arm64, ORT 1.32, 2 threads per runtime, `python -m scripts.onnx_parity`, synthetic fixtures):

  | Model | Runtime | Size | max \|Δp\| | Band flips | Median latency (torch → ONNX) |
  |---|---|---|---|---|---|
  | image (Swin) | fp32 | 353 MB | 0.0000 | 0 | 122 → 208 ms (slower) |
  | image | int8 | **95 MB** | 0.028 | 0 | 122 → **92 ms** |
  | audio (wav2vec2) | fp32 | 379 MB | 0.0000 | 0 | 149 → 348 ms (slower) |
  | audio | int8 (MatMul only) | 122 MB | 0.024 | 0 | 149 → 216 ms (slower) |
  | face (EfficientNet) | fp32 | 16 MB | 0.0003 | 0 | ~180 → **28 ms** |
- **Decision from the numbers:**
  - **face → ONNX fp32** (exact, ~6× faster): recommended `MML_ONNX_MODELS=["face"]`.
  - **image int8** saves ~260 MB and is a little faster, but misses the 0.02 parity gate by 0.008. It's opt-in only, after a C1 run shows accuracy holds; that's the step that frees memory for A5/A6.
  - **audio stays on torch:** ONNX was slower in both precisions here.
- **Things tried and rejected (measured):**
  - Per-channel int8 moved scores more (0.039 / 0.032).
  - Quantising the face convs gave 4.4 MB but was 2.3× slower with |Δp| up to 0.36.
  - wav2vec2's weight-norm conv can't be quantised by ORT, so audio quantises MatMul/Gemm only.
- **Not done:** OpenVINO (the design's option); and "Measure, don't assume" for peak RSS and accuracy still needs the C1 run with datasets.
- **Tests.** `tests/test_onnx_runtime.py` builds a random EfficientNet and tiny Swin / wav2vec2 models locally. It covers export, manifest refusals (wrong model, tampered file, other weights, other normalisation), parity (fp32 ≤ 1e-3), int8 loading, label-map self-check, lazy torch for Grad-CAM, registry selection and the parity script's exit codes. CI installs `requirements-onnx.txt`.

---

## D2. Content-hash result cache

| | |
|---|---|
| Priority | **Should** |
| Effort | S (1 week) |
| Estimated lines | backend 400 · frontend 100 · tests 400 → **~0.9k** |

**What it does.** The API computes the SHA-256 while streaming the upload, which it already reads once for the size cap. If a result for `(sha256, model revisions, pipeline version)` exists within retention, it returns it immediately with `details.cached=true` (additive).
- The cache key is a **hash**, and the cache stores only results. This is no more than the existing 7-day result retention.
- It invalidates automatically when the model revision or pipeline version changes.
- Big wins for viral media: the same file submitted by many Reddit and Telegram users.

**Tests.** Same file twice gives one worker task. Bumping the pinned revision causes a re-analysis. Different bytes with the same name give no hit.

---

## D3. Model memory manager

| | |
|---|---|
| Priority | **Could** |
| Effort | S–M (1.5 weeks) |
| Estimated lines | backend 600 · tests 500 → **~1.1k** |

**What it does.** An LRU loader in the registry: models marked `lazy` load on first use and unload after `MML_MODEL_IDLE_S` when the RSS is above `MML_WORKER_RSS_SOFT_MB`.
- It keeps the lock-guarded single-registry rule (CLAUDE.md rule 5).
- Heartbeats report `loaded` honestly, so `/ready` and `/models` stay correct.
- It lets rare, heavy extractors (A8 lip-sync, A9 rPPG) live in `worker-video` without permanently holding RAM.

**Status: built.**
- **Code.** `app/services/memory.py` holds `MemoryManager`, one per worker process, installed in `worker_process_init` when `MML_LAZY_MODELS` is set. `Detector` gains `last_used` (stamped by every `ensure_loaded`), `load_failed`, `release()` and `unload()`, under the same lock as `load`. `release()` is implemented for the image, face and audio detectors. The video detector is a composite: it reports `loaded` only while the shared face model is resident.
- **Policy.** Lazy keys are skipped at start (and so is `video` when `face` is lazy) and load on first use. Every `MML_MEMORY_CHECK_INTERVAL_S`, idle models (`MML_MODEL_IDLE_S`) are unloaded, least recently used first, while RSS is above `MML_WORKER_RSS_SOFT_MB` (0 = whenever idle). After each unload the manager runs `gc.collect()` and `malloc_trim(0)`, then measures again. If RSS can't be read, nothing is unloaded rather than risking load/unload churn.
- **Safety.** Celery `task_prerun`/`task_postrun` count running tasks under the manager's lock, and a sweep holds that lock. So weights are never dropped mid-prediction, and a task never starts on half-dropped weights (tested with a blocked thread). A reload re-checks the face weights' SHA-256.
- **Contract (API 1.5, additive).** Heartbeats now carry `lazy` and `failed`. In `/models`:
  - `loaded` keeps its meaning for clients, "a worker can serve it", so the web app's readiness check is unchanged;
  - new `resident` says whether the model is in memory now;
  - new `lazy` says whether it is in `MML_LAZY_MODELS`.

  `/ready` counts a lazy model that hasn't failed as servable.
- **Default off.** `MML_LAZY_MODELS` is empty, so the memory budget in Section 11 is unchanged until the team opts in. A8 and A9 would be the first users.
- **Tests.** `tests/test_memory.py` covers the LRU, soft limit, busy and lock behaviour, readiness, older heartbeats, and a real EfficientNet unload/reload with the checksum.

## Sources

1. Hugging Face Optimum quick tour (ONNX Runtime quantisation): https://huggingface.co/docs/optimum/v1.27.0/quicktour · dynamic-quantisation walkthrough: https://www.philschmid.de/optimizing-transformers-with-optimum
