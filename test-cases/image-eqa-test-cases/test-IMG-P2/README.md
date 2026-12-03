# test-IMG-P2: One or more faces detected

Source: `docs/eqa-analysis/image-analysis-eqa.md` (section: Face-detection outcome)

| Field | Value |
|---|---|
| EC ID | IMG-P2 |
| Equivalence class | One or more faces detected |
| Type | Valid |
| Representative input | Clear image containing a visible face |

## Results

| File | Size | Format / dimensions | Expected result | Actual result |
|---|---|---|---|---|
| `img-p2-one-face-astronaut.jpg` | 74,962 B | JPEG, 512 × 512 (262,144 px) | Whole-image result and face check | Accepted; 1 face found |
| `img-p2-two-faces-astronaut.jpg` | 149,172 B | JPEG, 1024 × 512 (524,288 px) | Whole-image result and face check | Accepted; 2 faces found |

## Source of files

- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)

## Notes

Do not require a particular real/fake verdict.
