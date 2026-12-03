# test-SIG-I3: Oversized or malformed input

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-I3 |
| Equivalence class | Oversized or malformed input |
| Type | Invalid |
| Representative input | File exceeding the implementation's configured limit, or a non-File value in a unit test |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| (stand-in for a 3 GB file) | - | Handled safely with an error; no crash | Rejected safely: "File size (3.00 GB) exceeds the 2.00 GB inspection limit." |
| (not a File: a plain string) | - | Handled safely with an error; no crash | Rejected safely: "Invalid input: expected a browser File object." |

## Files

- None (see Notes)

## Notes

No test file is included: a file over the 2 GB limit is too large to keep in the repository. The check was run with a stand-in that reports a 3 GB size, and with a value that is not a file.
