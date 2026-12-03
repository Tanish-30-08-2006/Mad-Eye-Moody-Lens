# test-DUP-N2: Fewer than 2 images

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-N2 |
| Equivalence class | Fewer than 2 images |
| Type | Invalid |
| Representative input | Select only 1 image |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-n2-single-image.jpg` | - | Comparison is blocked; API rejects the request | Batch rejected: "At least 2 images are required for duplicate comparison." |

## Files

- `dup-n2-single-image.jpg` (21,079 B)
