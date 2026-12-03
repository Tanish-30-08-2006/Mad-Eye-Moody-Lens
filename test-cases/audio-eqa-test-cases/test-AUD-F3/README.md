# test-AUD-F3: Supported FLAC, OGG or M4A

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: File format)

| Field | Value |
|---|---|
| EC ID | AUD-F3 |
| Equivalence class | Supported FLAC, OGG or M4A |
| Type | Valid |
| Representative input | One ordinary supported file |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-f3-speech.flac` | 399,159 B | FLAC, 9.0 s | Accepted if the backend recognises the content | Accepted for analysis |
| `aud-f3-speech.m4a` | 103,853 B | M4A, 9.0 s | Accepted if the backend recognises the content | Accepted for analysis |
| `aud-f3-speech.ogg` | 93,606 B | OGG, 9.0 s | Accepted if the backend recognises the content | Accepted for analysis |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data

## Notes

One speech file for each of FLAC, OGG and M4A.
