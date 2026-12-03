# test-AUD-D3: Audio longer than 10 minutes

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: File size and duration)

| Field | Value |
|---|---|
| EC ID | AUD-D3 |
| Equivalence class | Audio longer than 10 minutes |
| Type | Invalid |
| Representative input | Audio longer than 10 minutes |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-d3-11min-speech.mp3` | 3.77 MB | MP3, 11 min | Rejected by duration limit | Rejected: audio is longer than 10 minutes |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data

## Notes

The file is only about 4 MB, so duration is the only reason it is rejected.
