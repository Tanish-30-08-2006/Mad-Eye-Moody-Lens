# Video Analysis: EQA test files

Ready-made input files for every video equivalence class (Part B) in `docs/eqa-analysis/audio-video-eqa.md`. Each `test-<EC ID>/` folder holds the input files and a README with the expected and actual result for each file.

The actual results come from running every file through the backend's own checks. The AI models were not run, so no fake/real scores are listed.

| EC ID | Equivalence class | Type | Files | Expected result | Actual result |
|---|---|---|---|---|---|
| [VID-F1](test-VID-F1/) | Supported MP4 | Valid | `vid-f1-face-speech.mp4` | Accepted for video job | Accepted for video job |
| [VID-F2](test-VID-F2/) | Supported WEBM, MOV, MKV or AVI | Valid | `vid-f2-face-speech.avi`, `vid-f2-face-speech.mkv`, `vid-f2-face-speech.mov`, `vid-f2-face-speech.webm` | Accepted if the backend can open and read it | Accepted; face found in 24 of 24 frames<br>Accepted; 23 of 24 frames read, face found in all 23 |
| [VID-F3](test-VID-F3/) | Unsupported or non-video content | Invalid | `vid-f3-image-renamed.mp4`, `vid-f3-text-renamed.mp4` | Rejected; no video result | Rejected: unsupported video format |
| [VID-S1](test-VID-S1/) | Non-empty video at most 100 MB and no longer than 10 minutes | Valid | `vid-s1-short-face-clip.mp4` | Upload accepted | Upload accepted |
| [VID-S2](test-VID-S2/) | Video larger than 100 MB | Invalid | `vid-s2-over-100mb.mp4` | Rejected by size limit | Rejected: file is larger than 100 MB |
| [VID-D1](test-VID-D1/) | Video longer than 10 minutes | Invalid | `vid-d1-11min.mp4` | Rejected by duration limit | Rejected: video is longer than 10 minutes |
| [VID-R1](test-VID-R1/) | Video height at or below 2160 pixels | Valid | `vid-r1-1080p-face.mp4`, `vid-r1-720p-face.mp4` | Passes resolution check | Accepted (1920 × 1080)<br>Accepted (1280 × 720) |
| [VID-R2](test-VID-R2/) | Video height above 2160 pixels | Invalid | `vid-r2-4096x2304.mp4` | Rejected as above supported resolution | Rejected: video resolution above 4K is not supported |
| [VID-C1](test-VID-C1/) | Readable video containing detectable face(s) | Valid | `vid-c1-face.mp4` | Job completes and returns frame-based analysis | Accepted; face found in 24 of 24 frames |
| [VID-C2](test-VID-C2/) | Video cannot be opened or frames cannot be read | Invalid | `vid-c2-corrupted-data.mp4`, `vid-c2-truncated.mp4` | Fails with an error; no normal result | Rejected: the video file could not be opened |
| [VID-C3](test-VID-C3/) | No face detected in sampled frames | Valid input; processing limitation | `vid-c3-no-face.mp4` | Job can fail with a no-face message | Accepted, then failed: no face was detected (0 of 24 frames) |
| [VID-A1](test-VID-A1/) | Video has an audio track | Valid | `vid-a1-face-with-speech.mp4` | Audio check runs as well as frame analysis | Accepted; face found in 24 of 24 frames; audio check runs |
| [VID-A2](test-VID-A2/) | Video has no audio track | Valid | `vid-a2-face-no-audio-track.mp4`, `vid-a2-face-silent-audio-track.mp4` | Audio check skipped; frame analysis continues | Accepted; face found in 24 of 24 frames; audio check skipped |

## Sources

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)
- scikit-image sample `rocket.jpg` (SpaceX launch photo, public domain)

The videos are made from the two photos with a slow zoom, with the speech sample as the soundtrack where there is sound. The renamed, broken and silent files were generated.

`test-VID-S2/vid-s2-over-100mb.mp4` is larger than GitHub's 100 MB per-file limit, so it cannot be pushed to GitHub as a normal file.
