# test-VID-S2: Video larger than 100 MB

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: File size, duration and resolution)

| Field | Value |
|---|---|
| EC ID | VID-S2 |
| Equivalence class | Video larger than 100 MB |
| Type | Invalid |
| Representative input | Video over 100 MB |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-s2-over-100mb.mp4` | 107.13 MB | MP4, 1280 × 720, 40.0 s, with sound | Rejected by size limit | Rejected: file is larger than 100 MB |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)

## Notes

The video is only 40 seconds long at 720p, so file size is the only reason it is rejected. It is larger than GitHub's 100 MB per-file limit, so it cannot be pushed to GitHub as a normal file.
