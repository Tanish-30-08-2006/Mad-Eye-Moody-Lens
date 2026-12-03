# test-VID-C2: Video cannot be opened or frames cannot be read

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: Video content and processing outcome)

| Field | Value |
|---|---|
| EC ID | VID-C2 |
| Equivalence class | Video cannot be opened or frames cannot be read |
| Type | Invalid |
| Representative input | Corrupt/unsupported video stream |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-c2-corrupted-data.mp4` | 200,032 B | MP4, data broken | Fails with an error; no normal result | Rejected: the video file could not be opened |
| `vid-c2-truncated.mp4` | 105,007 B | MP4, data broken | Fails with an error; no normal result | Rejected: the video file could not be opened |

## Source of files

- Generated files

## Notes

Two files: an MP4 whose video data is broken, and an MP4 cut off halfway.
