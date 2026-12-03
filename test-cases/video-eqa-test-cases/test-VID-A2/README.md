# test-VID-A2: Video has no audio track

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: Video content and processing outcome)

| Field | Value |
|---|---|
| EC ID | VID-A2 |
| Equivalence class | Video has no audio track |
| Type | Valid |
| Representative input | Silent video |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-a2-face-no-audio-track.mp4` | 92,568 B | MP4, 1280 × 720, 10.0 s, no audio track | Audio check skipped; frame analysis continues | Accepted; face found in 24 of 24 frames; audio check skipped |
| `vid-a2-face-silent-audio-track.mp4` | 97,188 B | MP4, 1280 × 720, 10.0 s, silent audio track | Audio check skipped; frame analysis continues | Accepted; face found in 24 of 24 frames; audio check skipped |

## Source of files

- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)

## Notes

Two files: one with no audio track, and one with a completely silent audio track. Both are treated the same.
