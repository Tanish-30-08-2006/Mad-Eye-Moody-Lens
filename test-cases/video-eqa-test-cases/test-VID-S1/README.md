# test-VID-S1: Non-empty video at most 100 MB and no longer than 10 minutes

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: File size, duration and resolution)

| Field | Value |
|---|---|
| EC ID | VID-S1 |
| Equivalence class | Non-empty video at most 100 MB and no longer than 10 minutes |
| Type | Valid |
| Representative input | Short MP4 clip |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-s1-short-face-clip.mp4` | 129,719 B | MP4, 1280 × 720, 4.0 s, with sound | Upload accepted | Upload accepted |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)
