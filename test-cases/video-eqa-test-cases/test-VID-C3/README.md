# test-VID-C3: No face detected in sampled frames

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: Video content and processing outcome)

| Field | Value |
|---|---|
| EC ID | VID-C3 |
| Equivalence class | No face detected in sampled frames |
| Type | Valid input; processing limitation |
| Representative input | Clip with no visible face |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-c3-no-face.mp4` | 258,922 B | MP4, 1280 × 720, 10.0 s, with sound | Job can fail with a no-face message | Accepted, then failed: no face was detected (0 of 24 frames) |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
- scikit-image sample `rocket.jpg` (SpaceX launch photo, public domain)

## Notes

This is a known limitation of the current pipeline, not an invalid upload.
