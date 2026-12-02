# test-AUD-F2: Supported MP3

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: File format)

| Field | Value |
|---|---|
| EC ID | AUD-F2 |
| Equivalence class | Supported MP3 |
| Type | Valid |
| Representative input | Normal speech `.mp3` |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-f2-speech.mp3` | 145,492 B | MP3, 9.0 s | Accepted for analysis | Accepted for analysis |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
