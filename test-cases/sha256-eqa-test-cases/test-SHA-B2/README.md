# test-SHA-B2: Multiple files queued

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-B2 |
| Equivalence class | Multiple files queued |
| Type | Valid |
| Representative input | Select 2–3 files |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-b2-file-1.txt` | 38 B | Each file is hashed; results are shown separately | Hash generated: 2e7a36eee756…4890ad |
| `sha-b2-file-2.jpg` | 21,079 B | Each file is hashed; results are shown separately | Hash generated: 95a05bd271e7…beaec8 |
| `sha-b2-file-3.pdf` | 13,401 B | Each file is hashed; results are shown separately | Hash generated: 33273c41ee42…273ded |

## Files

- `sha-b2-file-1.txt` (38 B)
- `sha-b2-file-2.jpg` (21,079 B)
- `sha-b2-file-3.pdf` (13,401 B)
- `sha-b2-all-files.zip`: all the test files above in one zip
