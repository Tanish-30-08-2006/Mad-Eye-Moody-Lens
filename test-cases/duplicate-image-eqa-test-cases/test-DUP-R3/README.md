# test-DUP-R3: Potentially similar images (pHash distance 6–10)

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-R3 |
| Equivalence class | Potentially similar images (pHash distance 6–10) |
| Type | Valid result |
| Representative input | A modified/resized image with moderate similarity |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-r3-cropped-rotated.jpg`, `dup-r3-original.jpg` | - | Listed as `potentially_similar` | 2 valid image(s) compared; listed as potentially_similar (pHash distance 8) |

## Files

- `dup-r3-cropped-rotated.jpg` (20,528 B)
- `dup-r3-original.jpg` (21,079 B)
- `dup-r3-all-files.zip`: all the test files above in one zip

## Notes

The second image is cropped and slightly rotated, chosen so the pHash distance lands in the 6–10 range.
