# test-IMG-C1: Decodable image within 40 million pixels

Source: `docs/eqa-analysis/image-analysis-eqa.md` (section: Image content)

| Field | Value |
|---|---|
| EC ID | IMG-C1 |
| Equivalence class | Decodable image within 40 million pixels |
| Type | Valid |
| Representative input | Normal image that opens correctly |

## Results

| File | Size | Format / dimensions | Expected result | Actual result |
|---|---|---|---|---|
| `img-c1-rocket.jpg` | 57,005 B | JPEG, 640 × 427 (273,280 px) | Image analysis proceeds | Image accepted for analysis |

## Source of files

- scikit-image sample `rocket.jpg` (SpaceX launch photo, public domain)
