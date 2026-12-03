# test-DUP-R4: No strong match (pHash distance above 10)

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-R4 |
| Equivalence class | No strong match (pHash distance above 10) |
| Type | Valid result |
| Representative input | Two visually unrelated images |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-r4-coffee.jpg`, `dup-r4-rocket.jpg` | - | Listed under no strong matches | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |

## Files

- `dup-r4-coffee.jpg` (21,079 B)
- `dup-r4-rocket.jpg` (11,767 B)
- `dup-r4-all-files.zip`: all the test files above in one zip
