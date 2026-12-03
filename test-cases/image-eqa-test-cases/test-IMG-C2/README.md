# test-IMG-C2: Corrupted or undecodable image

Source: `docs/eqa-analysis/image-analysis-eqa.md` (section: Image content)

| Field | Value |
|---|---|
| EC ID | IMG-C2 |
| Equivalence class | Corrupted or undecodable image |
| Type | Invalid |
| Representative input | Truncated/corrupt image file |

## Results

| File | Size | Format / dimensions | Expected result | Actual result |
|---|---|---|---|---|
| `img-c2-corrupted-data.png` | 460,161 B | PNG, image data broken | Rejected as invalid image | Rejected: the image could not be opened |
| `img-c2-garbage-after-header.jpg` | 4,100 B | JPEG, image data broken | Rejected as invalid image | Rejected: the image could not be opened |
| `img-c2-truncated.png` | 230,080 B | PNG, image data broken | Rejected as invalid image | Rejected: the image could not be opened |

## Source of files

- Generated files

## Notes

Three variants: a PNG cut off halfway, a PNG with damaged image data, and a JPEG start followed by random bytes.
