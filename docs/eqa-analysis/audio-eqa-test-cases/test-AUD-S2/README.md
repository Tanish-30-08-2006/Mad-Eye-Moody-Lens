# test-AUD-S2: Audio larger than 25 MB

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: File size and duration)

| Field | Value |
|---|---|
| EC ID | AUD-S2 |
| Equivalence class | Audio larger than 25 MB |
| Type | Invalid |
| Representative input | Audio file over 25 MB |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-s2-over-25mb-speech.wav` | 30.26 MB | WAV, 3 min | Rejected by size limit | Rejected: file is larger than 25 MB |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data

## Notes

The clip is only about 3 minutes long, so file size is the only reason it is rejected.
