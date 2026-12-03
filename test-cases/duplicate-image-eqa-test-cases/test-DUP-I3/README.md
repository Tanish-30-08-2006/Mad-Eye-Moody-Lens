# test-DUP-I3: Image exceeds configured pixel limit

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-I3 |
| Equivalence class | Image exceeds configured pixel limit |
| Type | Invalid |
| Representative input | Image with more than 40 million pixels |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-i3-over-40mp.jpg`, `dup-i3-valid-1.jpg`, `dup-i3-valid-2.jpg` | - | Marked invalid and excluded | `dup-i3-over-40mp.jpg` excluded: "Image resolution (8000x5040) exceeds max allowed pixels."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |

## Files

- `dup-i3-over-40mp.jpg` (1.40 MB)
- `dup-i3-valid-1.jpg` (21,079 B)
- `dup-i3-valid-2.jpg` (11,767 B)
- `dup-i3-all-files.zip`: all the test files above in one zip
