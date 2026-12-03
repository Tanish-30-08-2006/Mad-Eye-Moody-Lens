# test-VID-F3: Unsupported or non-video content

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: File format)

| Field | Value |
|---|---|
| EC ID | VID-F3 |
| Equivalence class | Unsupported or non-video content |
| Type | Invalid |
| Representative input | Image/text file renamed `.mp4` |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-f3-image-renamed.mp4` | 114,415 B | PNG image named .mp4 | Rejected; no video result | Rejected: unsupported video format |
| `vid-f3-text-renamed.mp4` | 103 B | plain text named .mp4 | Rejected; no video result | Rejected: unsupported video format |

## Source of files

- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)

## Notes

An image and a text file, both renamed to `.mp4`.
