# test-AUD-D2: Audio from 0.5 seconds through 10 minutes

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: File size and duration)

| Field | Value |
|---|---|
| EC ID | AUD-D2 |
| Equivalence class | Audio from 0.5 seconds through 10 minutes |
| Type | Valid |
| Representative input | Speech clip of a few seconds |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-d2-5s-speech.wav` | 160,078 B | WAV, 5.0 s | Analysis proceeds | Accepted; 2 segments (0–4 s, 4–5 s) |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
