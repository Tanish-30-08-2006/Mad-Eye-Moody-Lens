# test-SIG-F1: Recognised file with matching extension

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-F1 |
| Equivalence class | Recognised file with matching extension |
| Type | Valid |
| Representative input | Genuine PNG named `sample.png` |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-f1-sample.png` | 19,619 B | File type is identified; extension/signature match | MATCH · PNG Image · signature at offset 0 |

## Files

- `sig-f1-sample.png` (19,619 B)

## Notes

The file name follows the EQA's `sample.png` example with the EC ID prefix.
