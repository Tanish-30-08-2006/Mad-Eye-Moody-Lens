# test-HEX-N2: Byte navigation: Enter a valid offset

Source: `docs/eqa-analysis/hex-viewer-eqa.md` (the doc has no EC IDs; this ID was given in the test folder only)

| Field | Value |
|---|---|
| EC ID | HEX-N2 |
| Equivalence class | Byte navigation: Enter a valid offset |
| Type | Byte navigation |
| Representative input | Enter a valid offset |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `hex-n2-counting-bytes.bin` | 8,192 B | Viewer jumps to the correct position | Jumped correctly: 0x100 → byte 00, 4096 → byte 00, 0x1FFF → byte FF, 1000 → byte E8 |

## Files

- `hex-n2-counting-bytes.bin` (8,192 B)
- `hex-n2-offsets-to-enter.txt` (233 B)
- `hex-n2-all-files.zip`: all the test files above in one zip

## Notes

The file holds counting bytes (the byte at offset N is N mod 256), so every offset has a known value. Offsets to enter are in `hex-n2-offsets-to-enter.txt`.
