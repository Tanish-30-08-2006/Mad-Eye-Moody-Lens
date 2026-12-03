# test-VID-R2: Video height above 2160 pixels

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: File size, duration and resolution)

| Field | Value |
|---|---|
| EC ID | VID-R2 |
| Equivalence class | Video height above 2160 pixels |
| Type | Invalid |
| Representative input | Video taller than 2160 pixels |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-r2-4096x2304.mp4` | 804,263 B | MP4, 4096 × 2304, 3.0 s, no audio track | Rejected as above supported resolution | Rejected: video resolution above 4K is not supported |

## Source of files

- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)

## Notes

4096 × 2304: the height (2304) is above 2160.
