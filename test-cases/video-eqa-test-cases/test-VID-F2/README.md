# test-VID-F2: Supported WEBM, MOV, MKV or AVI

Source: `docs/eqa-analysis/audio-video-eqa.md` (Part B, section: File format)

| Field | Value |
|---|---|
| EC ID | VID-F2 |
| Equivalence class | Supported WEBM, MOV, MKV or AVI |
| Type | Valid |
| Representative input | One ordinary supported video |

## Results

| File | Size | Format / details | Expected result | Actual result |
|---|---|---|---|---|
| `vid-f2-face-speech.avi` | 1.25 MB | AVI, 1280 × 720, 10.1 s, with sound | Accepted if the backend can open and read it | Accepted; face found in 24 of 24 frames |
| `vid-f2-face-speech.mkv` | 205,745 B | MKV, 1280 × 720, 10.0 s, with sound | Accepted if the backend can open and read it | Accepted; 23 of 24 frames read, face found in all 23 |
| `vid-f2-face-speech.mov` | 210,065 B | MOV, 1280 × 720, 10.0 s, with sound | Accepted if the backend can open and read it | Accepted; face found in 24 of 24 frames |
| `vid-f2-face-speech.webm` | 3.46 MB | WEBM, 1280 × 720, 10.0 s, with sound | Accepted if the backend can open and read it | Accepted; face found in 24 of 24 frames |

## Source of files

- LibriSpeech sample `5703-47212-0000` (human read speech, CC BY 4.0), from the librosa example data
- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)

## Notes

One video for each of WEBM, MOV, MKV and AVI. For the MKV file, one of the 24 frames could not be read, so 23 frames were used.
