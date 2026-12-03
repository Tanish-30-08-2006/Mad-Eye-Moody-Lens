# test-IMG-S1: Non-empty file, at most 10 MB

Source: `docs/eqa-analysis/image-analysis-eqa.md` (section: File size and presence)

| Field | Value |
|---|---|
| EC ID | IMG-S1 |
| Equivalence class | Non-empty file, at most 10 MB |
| Type | Valid |
| Representative input | Small supported image |

## Results

| File | Size | Format / dimensions | Expected result | Actual result |
|---|---|---|---|---|
| `img-s1-small-rocket.jpg` | 11,031 B | JPEG, 320 × 214 (68,480 px) | Upload accepted | Upload accepted |

## Source of files

- scikit-image sample `rocket.jpg` (SpaceX launch photo, public domain)
