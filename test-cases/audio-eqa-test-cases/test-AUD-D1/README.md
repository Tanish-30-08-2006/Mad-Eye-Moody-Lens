# test-AUD-D1: Audio shorter than 0.5 seconds

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: File size and duration)

| Field | Value |
|---|---|
| EC ID | AUD-D1 |
| Equivalence class | Audio shorter than 0.5 seconds |
| Type | Invalid |
| Representative input | Very short clip |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-d1-0.3s-speech.wav` | 9,678 B | WAV, 0.3 s | Rejected as too short | Rejected: audio is shorter than 0.5 seconds |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
