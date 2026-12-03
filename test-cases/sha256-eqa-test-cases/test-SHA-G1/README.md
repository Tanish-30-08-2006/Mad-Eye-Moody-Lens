# test-SHA-G1: Non-empty file of any file type, up to 1 GB

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-G1 |
| Equivalence class | Non-empty file of any file type, up to 1 GB |
| Type | Valid |
| Representative input | Small TXT, JPG or PDF file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-g1-sample.jpg` | 21,079 B | SHA-256 hash is generated | Hash generated: 95a05bd271e7…beaec8 |
| `sha-g1-sample.pdf` | 13,401 B | SHA-256 hash is generated | Hash generated: 33273c41ee42…273ded |
| `sha-g1-sample.txt` | 38 B | SHA-256 hash is generated | Hash generated: 2e7a36eee756…4890ad |

## Files

- `sha-g1-sample.jpg` (21,079 B)
- `sha-g1-sample.pdf` (13,401 B)
- `sha-g1-sample.txt` (38 B)
- `sha-g1-all-files.zip`: all the test files above in one zip
