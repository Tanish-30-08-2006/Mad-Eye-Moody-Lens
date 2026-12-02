# Audio Analysis: EQA test files

Ready-made input files for every audio equivalence class (Part A) in `docs/eqa-analysis/audio-video-eqa.md`. Each `test-<EC ID>/` folder holds the input files and a README with the expected and actual result for each file.

The actual results come from running every file through the backend's own checks. The AI models were not run, so no fake/real scores are listed.

| EC ID | Equivalence class | Type | Files | Expected result | Actual result |
|---|---|---|---|---|---|
| [AUD-F1](test-AUD-F1/) | Supported WAV | Valid | `aud-f1-speech.wav` | Accepted for analysis | Accepted for analysis |
| [AUD-F2](test-AUD-F2/) | Supported MP3 | Valid | `aud-f2-speech.mp3` | Accepted for analysis | Accepted for analysis |
| [AUD-F3](test-AUD-F3/) | Supported FLAC, OGG or M4A | Valid | `aud-f3-speech.flac`, `aud-f3-speech.m4a`, `aud-f3-speech.ogg` | Accepted if the backend recognises the content | Accepted for analysis |
| [AUD-F4](test-AUD-F4/) | Unsupported or non-audio content | Invalid | `aud-f4-image-renamed.wav`, `aud-f4-text-renamed.wav` | Rejected as unsupported content | Rejected: unsupported audio format |
| [AUD-S1](test-AUD-S1/) | Non-empty audio at most 25 MB and no longer than 10 minutes | Valid | `aud-s1-short-speech.wav` | Upload accepted | Upload accepted |
| [AUD-S2](test-AUD-S2/) | Audio larger than 25 MB | Invalid | `aud-s2-over-25mb-speech.wav` | Rejected by size limit | Rejected: file is larger than 25 MB |
| [AUD-D1](test-AUD-D1/) | Audio shorter than 0.5 seconds | Invalid | `aud-d1-0.3s-speech.wav` | Rejected as too short | Rejected: audio is shorter than 0.5 seconds |
| [AUD-D2](test-AUD-D2/) | Audio from 0.5 seconds through 10 minutes | Valid | `aud-d2-5s-speech.wav` | Analysis proceeds | Accepted; 2 segments (0–4 s, 4–5 s) |
| [AUD-D3](test-AUD-D3/) | Audio longer than 10 minutes | Invalid | `aud-d3-11min-speech.mp3` | Rejected by duration limit | Rejected: audio is longer than 10 minutes |
| [AUD-C1](test-AUD-C1/) | Decodable audio with an audio stream | Valid | `aud-c1-speech.wav` | Result with a synthetic-speech score and time segments | Accepted; 4 segments (0–4 s, 4–8 s, 8–12 s, 12–14.84 s) |
| [AUD-C2](test-AUD-C2/) | File has no audio stream or cannot be decoded | Invalid | `aud-c2-corrupted.mp3`, `aud-c2-corrupted.wav`, `aud-c2-video-without-audio.mp4` | Rejected; no normal result | Rejected: the audio file could not be opened<br>Rejected: the file has no audio stream |
| [AUD-O1](test-AUD-O1/) | Audio produces one or more 4-second analysis windows | Valid | `aud-o1-9s-speech.wav` | Timeline/segments returned; the last one may be shorter | Accepted; 3 segments (0–4 s, 4–8 s, 8–8.99 s) |

## Sources

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
- scikit-image sample `rocket.jpg` (SpaceX launch photo, public domain) (only for the silent video in AUD-C2)

The audio files are cut, looped or converted from the speech sample. The renamed and broken files were generated.
