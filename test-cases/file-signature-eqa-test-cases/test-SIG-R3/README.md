# test-SIG-R3: Open detected signature in Hex Viewer

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-R3 |
| Equivalence class | Open detected signature in Hex Viewer |
| Type | Valid action |
| Representative input | Recognised file with a signature offset |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-r3-sample.dcm` | 224 B | Hex Viewer opens with the correct offset/length and signature bytes highlighted | MATCH · DICOM Medical Image · signature at offset 128 · Hex Viewer opens at offset 128, highlighting 4 bytes |

## Files

- `sig-r3-sample.dcm` (224 B)
