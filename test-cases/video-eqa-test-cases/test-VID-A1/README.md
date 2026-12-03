# test-VID-A1: Video has an audio track

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: Video content and processing outcome)

| Field | Value |
|---|---|
| EC ID | VID-A1 |
| Equivalence class | Video has an audio track |
| Type | Valid |
| Representative input | Video with audible speech |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-a1-face-with-speech.mp4` | 210,014 B | MP4, 1280 × 720, 10.0 s, with sound | Audio check runs as well as frame analysis | Accepted; face found in 24 of 24 frames; audio check runs |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)
