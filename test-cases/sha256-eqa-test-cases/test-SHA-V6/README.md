# test-SHA-V6: Uploaded candidate cannot be hashed or has invalid hash

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-V6 |
| Equivalence class | Uploaded candidate cannot be hashed or has invalid hash |
| Type | Invalid result |
| Representative input | Candidate with hashing error |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| sha-v6-evidence.txt + sha-v6-manifest.json | - | `INVALID` | sha-v6-evidence.txt: INVALID |

## Files

- `sha-v6-evidence.txt` (41 B)
- `sha-v6-manifest.json` (364 B)
- `sha-v6-all-files.zip`: all the test files above in one zip

## Notes

A real hashing failure needs a file over 1 GB, so the failure was simulated for the uploaded file.
