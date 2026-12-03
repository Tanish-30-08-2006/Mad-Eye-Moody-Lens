# test-AUD-S1: Non-empty audio at most 25 MB and no longer than 10 minutes

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: File size and duration)

| Field | Value |
|---|---|
| EC ID | AUD-S1 |
| Equivalence class | Non-empty audio at most 25 MB and no longer than 10 minutes |
| Type | Valid |
| Representative input | Short speech recording |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-s1-short-speech.wav` | 160,078 B | WAV, 5.0 s | Upload accepted | Upload accepted |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
