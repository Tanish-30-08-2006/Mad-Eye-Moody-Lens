# test-SIG-F3: Recognised container with ambiguous subtype

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-F3 |
| Equivalence class | Recognised container with ambiguous subtype |
| Type | Valid / cautious result |
| Representative input | DOCX or EPUB file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-f3-sample.docx` | 914 B | Classified as a possible container subtype where exact subtype cannot be established | POSSIBLE CONTAINER FORMAT · ZIP / ZIP-Based Container · signature at offset 0 · structure checked, no problems |
| `sig-f3-sample.epub` | 921 B | Classified as a possible container subtype where exact subtype cannot be established | POSSIBLE CONTAINER FORMAT · ZIP / ZIP-Based Container · signature at offset 0 · structure checked, no problems |

## Files

- `sig-f3-sample.docx` (914 B)
- `sig-f3-sample.epub` (921 B)
- `sig-f3-all-files.zip`: all the test files above in one zip
