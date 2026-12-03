# test-IMG-C3: Image exceeds 40 million pixels

Source: `docs/eqa-analysis/image-analysis-eqa.md` (section: Image content)

| Field | Value |
|---|---|
| EC ID | IMG-C3 |
| Equivalence class | Image exceeds 40 million pixels |
| Type | Invalid |
| Representative input | Image over 40 MP but under 10 MB |

## Results

| File | Size | Format / dimensions | Expected result | Actual result |
|---|---|---|---|---|
| `img-c3-over-40mp-rocket.jpg` | 1.40 MB | JPEG, 8000 × 5040 (40,320,000 px) | Rejected by pixel limit | Rejected: image resolution is too large |

## Source of files

- scikit-image sample `rocket.jpg` (SpaceX launch photo, public domain)

## Notes

The file is only about 1.4 MB, so the pixel limit (not the file-size limit) is the reason for rejection.
