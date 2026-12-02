# test-SIG-I2: Large file

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-I2 |
| Equivalence class | Large file |
| Type | Valid |
| Representative input | Large file with a known signature near its beginning |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-i2-large-image.png` | 20.41 MB | Inspected using bounded file reads; entire payload is not loaded unnecessarily | MATCH · PNG Image · signature at offset 0 · read 65,536 of 21,397,777 bytes |

## Files

- `sig-i2-large-image.png` (20.41 MB)
