# test-SIG-S1: Signature at the standard file offset

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-S1 |
| Equivalence class | Signature at the standard file offset |
| Type | Valid |
| Representative input | Genuine PNG, JPEG or PDF |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-s1-sample.jpg` | 4,737 B | Signature is detected at its expected offset | MATCH · JPEG Image · signature at offset 0 |
| `sig-s1-sample.pdf` | 13,401 B | Signature is detected at its expected offset | MATCH · PDF Document · signature at offset 0 |
| `sig-s1-sample.png` | 19,619 B | Signature is detected at its expected offset | MATCH · PNG Image · signature at offset 0 |

## Files

- `sig-s1-sample.jpg` (4,737 B)
- `sig-s1-sample.pdf` (13,401 B)
- `sig-s1-sample.png` (19,619 B)
- `sig-s1-all-files.zip`: all the test files above in one zip
