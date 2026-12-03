# test-SIG-F2: Recognised file with mismatched extension

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-F2 |
| Equivalence class | Recognised file with mismatched extension |
| Type | Valid warning |
| Representative input | Genuine PNG renamed `sample.jpg` |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-f2-png-renamed.jpg` | 19,619 B | Content is identified as PNG; extension mismatch warning is shown | EXTENSION MISMATCH · PNG Image · signature at offset 0 · extension: Mismatch, MIME: Mismatch |

## Files

- `sig-f2-png-renamed.jpg` (19,619 B)
