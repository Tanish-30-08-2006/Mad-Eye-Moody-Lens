# test-AUD-C1: Decodable audio with an audio stream

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: Audio content and output)

| Field | Value |
|---|---|
| EC ID | AUD-C1 |
| Equivalence class | Decodable audio with an audio stream |
| Type | Valid |
| Representative input | Ordinary speech recording |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-c1-speech.wav` | 474,958 B | WAV, 14.8 s | Result with a synthetic-speech score and time segments | Accepted; 4 segments (0–4 s, 4–8 s, 8–12 s, 12–14.84 s) |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
