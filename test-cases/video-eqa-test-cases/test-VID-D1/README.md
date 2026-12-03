# test-VID-D1: Video longer than 10 minutes

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: File size, duration and resolution)

| Field | Value |
|---|---|
| EC ID | VID-D1 |
| Equivalence class | Video longer than 10 minutes |
| Type | Invalid |
| Representative input | Video over 10 minutes |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-d1-11min.mp4` | 269,015 B | MP4, 320 × 180, 11 min, no audio track | Rejected by duration limit | Rejected: video is longer than 10 minutes |

## Source of files

- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)

## Notes

The file is small and low resolution, so duration is the only reason it is rejected.
