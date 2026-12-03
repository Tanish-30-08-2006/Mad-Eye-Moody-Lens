# Speech models on ASVspoof 2019 LA (C1), 3 Dec 2026

**Data.** ASVspoof 2019 Logical Access, evaluation set, from the Hugging Face copy `SpeechAntiSpoofingBenchmarks/ASVspoof2019_LA` (first of nine test shards). From that shard (856 bona fide, 7,060 spoofed clips) a fixed sample (seed 314) of **500 bona fide + 500 spoofed** 16 kHz FLAC clips was scored. The audio is not committed (ASVspoof terms, research use); only scores and reports are.

**Run.** `python -m bench --target audio --adapter folder` for wav2vec2. The bench CLI has no AASIST target, so AASIST was scored with the same `bench.runners.run` and `bench.report` code and the product's `AasistDetector` (weights pinned by SHA-256). MacBook Air (Apple silicon), CPU only, one process. No clip was skipped.

| Model | AUC | EER | TPR at 1 % FPR | Latency p50 / p95 (s per clip) | Peak RSS |
|---|---:|---:|---:|---:|---:|
| wav2vec2 `MelodyMachine/Deepfake-audio-detection-V2` (main model) | 0.816 | 21.4 % | 42.8 % | 0.11 / 0.38 | 690 MB |
| AASIST `clovaai/aasist` (optional second model) | 0.999 | 1.2 % | 98.6 % | 0.18 / 0.38 | 1,049 MB* |
| Both, overall = higher score (the product with `MML_AASIST_ENABLED=true`) | 0.999 | 0.9 % | — | — | — |

\*Peak memory of the whole benchmark process, which also loads the main model registry.

**With the product's verdict bands** (≤ 0.35 likely real, ≥ 0.65 likely fake):

| Model | Real clips → likely real / uncertain / likely fake | Spoofed clips → likely real / uncertain / likely fake |
|---|---|---|
| wav2vec2 | 500 / 0 / 0 | **306** / 8 / 186 |
| AASIST | 498 / 1 / 1 | 17 / 27 / 456 |
| Both (higher score) | 498 / 1 / 1 | 9 / 22 / 469 |

## What this means

- **The main speech model never raised a false alarm here, but it missed most fakes:** 61 % of the spoofed clips were rated "likely real". A synthetic clip getting 0 % from it, as in manual testing, is consistent with this.
- **AASIST is far stronger on this data, but this is its home ground.** It was trained on the ASVspoof 2019 LA training set; the original paper reports 0.83 % EER on this evaluation set, and this run reproduces that. It says little about modern voice-cloning tools, phone or WhatsApp recompression, or background noise. The model card's warning (noisy, broadcast or music-backed audio can score high) still applies.
- **Turning AASIST on in production** (`MML_AASIST_ENABLED=true` on the API and the workers) cuts missed fakes on this data from 306 to 9 at a cost of one false alarm in 500. Measure it on recent, recompressed speech before relying on it.
- **Still to measure:** the image (Swin) and face (EfficientNet-B0) models. Those need labelled image and face datasets on disk (`python -m bench --target image|face`, see `docs/features/verification-guide.md` §3.7).

Files: `audio.*` (wav2vec2) and `aasist.*` (`.summary.json` metrics, `.scores.csv` per-clip scores, `.html` report).
