# test-AUD-O1: Audio produces one or more 4-second analysis windows

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: Audio content and output)

| Field | Value |
|---|---|
| EC ID | AUD-O1 |
| Equivalence class | Audio produces one or more 4-second analysis windows |
| Type | Valid |
| Representative input | 9-second speech clip |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-o1-9s-speech.wav` | 287,892 B | WAV, 9.0 s | Timeline/segments returned; the last one may be shorter | Accepted; 3 segments (0–4 s, 4–8 s, 8–8.99 s) |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
