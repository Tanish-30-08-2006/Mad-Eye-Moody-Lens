# test-SIG-S5: Valid structured container

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-S5 |
| Equivalence class | Valid structured container |
| Type | Valid |
| Representative input | Genuine ZIP archive or supported OOXML/EPUB file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-s5-sample.docx` | 914 B | Container structure is checked before subtype classification | POSSIBLE CONTAINER FORMAT · ZIP / ZIP-Based Container · signature at offset 0 · structure checked, no problems |
| `sig-s5-sample.zip` | 263 B | Container structure is checked before subtype classification | MATCH · ZIP / ZIP-Based Container · signature at offset 0 · structure checked, no problems |

## Files

- `sig-s5-sample.docx` (914 B)
- `sig-s5-sample.zip` (263 B)
- `sig-s5-all-files.zip`: all the test files above in one zip
