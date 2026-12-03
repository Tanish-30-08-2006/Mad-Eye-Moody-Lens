# test-HEX-N3: Byte navigation: Enter an invalid or out-of-range offset

Source: `docs/eqa-analysis/hex-viewer-eqa.md` (the doc has no EC IDs; this ID was given in the test folder only)

| Field | Value |
|---|---|
| EC ID | HEX-N3 |
| Equivalence class | Byte navigation: Enter an invalid or out-of-range offset |
| Type | Byte navigation |
| Representative input | Enter an invalid or out-of-range offset |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| 0x2000 (hex) | - | Invalid input is handled clearly; viewer does not crash | Rejected: "Offset 0x2000 is outside the file range (0x0 – 0x1FFF)." |
| 99999 (decimal) | - | Invalid input is handled clearly; viewer does not crash | Rejected: "Offset 99999 is outside the file range (0 – 8,191 bytes)." |
| -5 (decimal) | - | Invalid input is handled clearly; viewer does not crash | Rejected: "Decimal offset must contain digits 0–9 only." |
| 0xZZ (hex) | - | Invalid input is handled clearly; viewer does not crash | Rejected: "Hexadecimal offset must contain digits 0–9 and A–F only." |
| 12a (decimal) | - | Invalid input is handled clearly; viewer does not crash | Rejected: "Decimal offset must contain digits 0–9 only." |
| (blank) (decimal) | - | Invalid input is handled clearly; viewer does not crash | Rejected: "Enter a byte offset." |

## Files

- `hex-n3-counting-bytes.bin` (8,192 B)
- `hex-n3-invalid-offsets.txt` (206 B)
- `hex-n3-all-files.zip`: all the test files above in one zip

## Notes

Offsets to enter are in `hex-n3-invalid-offsets.txt`.
