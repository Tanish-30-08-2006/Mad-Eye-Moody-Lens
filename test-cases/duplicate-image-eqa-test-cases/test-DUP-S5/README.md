# test-DUP-S5: Total batch size greater than 200 MB

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-S5 |
| Equivalence class | Total batch size greater than 200 MB |
| Type | Invalid |
| Representative input | Files whose combined size exceeds 200 MB |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-s5-large-1.png`, `dup-s5-large-2.png`, `dup-s5-large-3.png` | - | Request is rejected | Batch rejected: "File is larger than 200 MB." |

## Files

- `dup-s5-large-1.png` (71.00 MB)
- `dup-s5-large-2.png` (71.00 MB)
- `dup-s5-large-3.png` (71.00 MB)

## Notes

Three ~70 MB images, about 211 MB in total. The page blocks the batch before upload; the backend rejects it as well. The three files total about 211 MB, so a zip of them would be over GitHub's 100 MB per-file limit. No zip was made.
