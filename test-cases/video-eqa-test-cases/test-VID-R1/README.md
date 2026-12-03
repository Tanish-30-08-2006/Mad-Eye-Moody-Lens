# test-VID-R1: Video height at or below 2160 pixels

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: File size, duration and resolution)

| Field | Value |
|---|---|
| EC ID | VID-R1 |
| Equivalence class | Video height at or below 2160 pixels |
| Type | Valid |
| Representative input | Standard 720p/1080p video |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-r1-1080p-face.mp4` | 203,610 B | MP4, 1920 × 1080, 5.0 s, with sound | Passes resolution check | Accepted (1920 × 1080) |
| `vid-r1-720p-face.mp4` | 142,661 B | MP4, 1280 × 720, 5.0 s, with sound | Passes resolution check | Accepted (1280 × 720) |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)

## Notes

One 1080p and one 720p video.
