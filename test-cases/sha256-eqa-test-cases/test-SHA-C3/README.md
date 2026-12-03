# test-SHA-C3: At least one pasted hash is invalid

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-C3 |
| Equivalence class | At least one pasted hash is invalid |
| Type | Invalid input |
| Representative input | Valid hash in A, malformed hash in B |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| sha-c3-hash-a.txt + sha-c3-hash-b.txt | - | Invalid-hash result is displayed | Invalid hash shown: "Hash B must be exactly 64 hexadecimal characters (currently 43)." |

## Files

- `sha-c3-hash-a.txt` (64 B)
- `sha-c3-hash-b.txt` (43 B)
- `sha-c3-all-files.zip`: all the test files above in one zip
