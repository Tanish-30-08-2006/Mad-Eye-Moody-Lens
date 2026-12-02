# test-AUD-C2: File has no audio stream or cannot be decoded

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part A, section: Audio content and output)

| Field | Value |
|---|---|
| EC ID | AUD-C2 |
| Equivalence class | File has no audio stream or cannot be decoded |
| Type | Invalid |
| Representative input | Video/image file or corrupt audio |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `aud-c2-corrupted.mp3` | 32,010 B | MP3, data broken | Rejected; no normal result | Rejected: the audio file could not be opened |
| `aud-c2-corrupted.wav` | 32,012 B | WAV, data broken | Rejected; no normal result | Rejected: the audio file could not be opened |
| `aud-c2-video-without-audio.mp4` | 127,411 B | MP4 video, 5 s, no sound | Rejected; no normal result | Rejected: the file has no audio stream |

## Source of files

- scikit-image sample `rocket.jpg` (SpaceX launch photo, public domain)
- Generated files

## Notes

Three files: a video with no sound, a broken WAV and a broken MP3.
