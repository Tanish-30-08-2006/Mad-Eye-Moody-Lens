# test-IMG-P1: No face detected

Source: `docs/eqa-analysis/image-analysis-eqa.md` (section: Face-detection outcome)

| Field | Value |
|---|---|
| EC ID | IMG-P1 |
| Equivalence class | No face detected |
| Type | Valid |
| Representative input | Clear landscape/object image |

## Results

| File | Size | Format / dimensions | Expected result | Actual result |
|---|---|---|---|---|
| `img-p1-no-face-coffee.jpg` | 79,975 B | JPEG, 600 × 400 (240,000 px) | Whole-image result only, no face check | Accepted; no face found |
| `img-p1-no-face-rocket.jpg` | 57,005 B | JPEG, 640 × 427 (273,280 px) | Whole-image result only, no face check | Accepted; no face found |

## Source of files

- scikit-image sample `coffee.png` (photo by Rachel Michetti, CC0)
- scikit-image sample `rocket.jpg` (SpaceX launch photo, public domain)
