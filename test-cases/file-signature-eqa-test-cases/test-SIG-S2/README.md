# test-SIG-S2: Signature located at a supported non-zero offset

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-S2 |
| Equivalence class | Signature located at a supported non-zero offset |
| Type | Valid |
| Representative input | TAR, DICOM or PDF with a preamble |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-s2-pdf-with-preamble.pdf` | 13,533 B | Signature is detected at the relevant offset | MATCH · PDF Document (Non-Zero Offset) · signature at offset 132 |
| `sig-s2-sample.dcm` | 224 B | Signature is detected at the relevant offset | MATCH · DICOM Medical Image · signature at offset 128 |
| `sig-s2-sample.tar` | 10,240 B | Signature is detected at the relevant offset | MATCH · POSIX TAR Archive (ustar) · signature at offset 257 |

## Files

- `sig-s2-pdf-with-preamble.pdf` (13,533 B)
- `sig-s2-sample.dcm` (224 B)
- `sig-s2-sample.tar` (10,240 B)
- `sig-s2-all-files.zip`: all the test files above in one zip
