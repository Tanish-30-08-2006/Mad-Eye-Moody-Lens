# test-VID-F1: Supported MP4

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: File format)

| Field | Value |
|---|---|
| EC ID | VID-F1 |
| Equivalence class | Supported MP4 |
| Type | Valid |
| Representative input | Ordinary MP4 video |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-f1-face-speech.mp4` | 210,014 B | MP4, 1280 × 720, 10.0 s, with sound | Accepted for video job | Accepted for video job |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)
