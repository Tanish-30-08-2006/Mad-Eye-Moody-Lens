# test-AUD-F4: Unsupported or non-audio content

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: File format)

| Field | Value |
|---|---|
| EC ID | AUD-F4 |
| Equivalence class | Unsupported or non-audio content |
| Type | Invalid |
| Representative input | Image/text file renamed `.wav` |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-f4-image-renamed.wav` | 114,415 B | PNG image named .wav | Rejected as unsupported content | Rejected: unsupported audio format |
| `aud-f4-text-renamed.wav` | 101 B | plain text named .wav | Rejected as unsupported content | Rejected: unsupported audio format |

## Source of files

- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)

## Notes

An image and a text file, both renamed to `.wav`.
