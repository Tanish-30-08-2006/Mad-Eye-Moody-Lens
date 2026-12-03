# test-VID-C1: Readable video containing detectable face(s)

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: Video content and processing outcome)

| Field | Value |
|---|---|
| EC ID | VID-C1 |
| Equivalence class | Readable video containing detectable face(s) |
| Type | Valid |
| Representative input | Short clip with a clear visible face |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-c1-face.mp4` | 210,014 B | MP4, 1280 × 720, 10.0 s, with sound | Job completes and returns frame-based analysis | Accepted; face found in 24 of 24 frames |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)
