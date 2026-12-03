# test-IMG-S3: File larger than 10 MB

Source: `docs/eqa-analysis/image-analysis-eqa.md` (section: File size and presence)

| Field | Value |
|---|---|
| EC ID | IMG-S3 |
| Equivalence class | File larger than 10 MB |
| Type | Invalid |
| Representative input | Supported image larger than 10 MB |

## Results

| File | Size | Format / dimensions | Expected result | Actual result |
|---|---|---|---|---|
| `img-s3-over-10mb-rocket.jpg` | 12.14 MB | JPEG, 6000 × 4000 (24,000,000 px) | Rejected with size-limit message | Rejected: file is larger than 10 MB |

## Source of files

- scikit-image sample `rocket.jpg` (SpaceX launch photo, public domain)

## Notes

The image is within the 40 million pixel limit, so file size is the only reason it is rejected.
