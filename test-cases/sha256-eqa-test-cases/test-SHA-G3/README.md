# test-SHA-G3: File larger than 1 GB

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-G3 |
| Equivalence class | File larger than 1 GB |
| Type | Invalid |
| Representative input | File over 1 GB |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| (stand-in for a 1.1 GB file) | - | Hashing fails with browser size-limit error | Rejected: File exceeds the 1 GB client-side browser memory limit (1.10 GB). |

## Files

- None (see Notes)

## Notes

No test file is included: a file over 1 GB is too large to keep in the repository. The size check was run with a stand-in that reports a 1.1 GB size. To test on the website, make one locally with `mkfile -n 1100m big-file.bin` (macOS).
