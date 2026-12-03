# SHA-256 Generator & Comparator — Equivalence Class Analysis (EQA)

**Source:** supplied project ZIP `Mad-Eye-Moody-Lens-main (3)(2).zip` (source snapshot).  
**Scope:** Generate Hashes, Compare Hashes & Files, and Verify Manifest tabs.  
**Method:** one representative input per class. Invalid classes are separate tests. Leave `Verified` blank until tested.

# Part A — Generate SHA-256 Hashes

## A1. File input

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SHA-G1 | Non-empty file of any file type, up to 1 GB | Valid | Small TXT, JPG or PDF file | SHA-256 hash is generated | ☐ |
| SHA-G2 | Empty file (0 bytes) | Valid | Zero-byte file | Empty-input SHA-256 hash is generated | ☐ |
| SHA-G3 | File larger than 1 GB | Invalid | File over 1 GB | Hashing fails with browser size-limit error | ☐ |

## A2. Batch processing

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SHA-B1 | One file queued | Valid | Select one file | File appears in queue and can be hashed | ☐ |
| SHA-B2 | Multiple files queued | Valid | Select 2–3 files | Each file is hashed; results are shown separately | ☐ |
| SHA-B3 | Remove or clear queued files | Valid action | Remove one file, then use Clear All | Selected queue updates/clears | ☐ |

## A3. Hash output and export

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SHA-O1 | File with known content | Valid | Text file containing `abc` | Hash equals the known SHA-256 value for `abc` | ☐ |
| SHA-O2 | Export completed hashes as CSV | Valid action | Generate one hash, click Export CSV | CSV downloads and contains filename and hash | ☐ |
| SHA-O3 | Export completed hashes as JSON | Valid action | Generate one hash, click Export JSON | JSON downloads and contains file/hash data | ☐ |

# Part B — Compare Hashes and Files

## B1. Pasted hash format

A valid SHA-256 value contains exactly 64 hexadecimal characters (`0–9`, `a–f`). The UI accepts uppercase and an optional `0x` prefix after normalization.

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SHA-P1 | Valid 64-character hexadecimal hash | Valid | NIST hash for `abc` | Accepted for comparison | ☐ |
| SHA-P2 | Valid hash with uppercase letters, spaces around it, or `0x` prefix | Valid | `0x` plus uppercase valid hash | Normalized and accepted | ☐ |
| SHA-P3 | Empty hash field | Invalid | Leave Hash A empty | Validation message says hash cannot be empty | ☐ |
| SHA-P4 | Hash shorter or longer than 64 characters | Invalid | 63-character hash | Validation message says exactly 64 characters are required | ☐ |
| SHA-P5 | 64 characters containing non-hex characters | Invalid | 63 hex characters plus `z` | Validation message says only hexadecimal characters are allowed | ☐ |

## B2. Hash comparison outcome

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SHA-C1 | Two valid hashes are identical after normalization | Valid result | Paste the same known hash into A and B | Match result is displayed | ☐ |
| SHA-C2 | Two valid hashes are different | Valid result | Paste two different known hashes | No-match result is displayed | ☐ |
| SHA-C3 | At least one pasted hash is invalid | Invalid input | Valid hash in A, malformed hash in B | Invalid-hash result is displayed | ☐ |

## B3. File comparison

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SHA-F1 | Two files contain identical bytes | Valid result | Same file selected as A and B | Hashes match | ☐ |
| SHA-F2 | Two files have different bytes | Valid result | Original file and a changed copy | Hashes do not match | ☐ |

# Part C — Verify Manifest

## C1. Manifest input and structure

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SHA-M1 | Valid JSON manifest with schema version 1.x and a `files` array | Valid | Exported JSON manifest | Manifest is loaded and file count is shown | ☐ |
| SHA-M2 | Empty manifest text | Invalid/empty input | Leave manifest text blank | No manifest is loaded; no error is required while empty | ☐ |
| SHA-M3 | Malformed JSON | Invalid | `{bad json` | Parse error is displayed | ☐ |
| SHA-M4 | JSON is not an object or has no `files` array | Invalid | `[]` or object without `files` | Manifest is rejected | ☐ |
| SHA-M5 | Unsupported schema version | Invalid | `schemaVersion: "2.0"` | Unsupported-version error is displayed | ☐ |
| SHA-M6 | Manifest entry has missing filename or invalid/missing hash | Invalid | Entry with blank filename or short hash | Manifest is rejected | ☐ |
| SHA-M7 | Duplicate filenames in manifest | Valid with warning | Two entries named `evidence.txt` | Duplicate-filename warning is displayed | ☐ |

## C2. File verification outcomes

Use a manifest containing one or more known files. Verification matches entries by filename (case-insensitive) and compares their SHA-256 hashes.

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SHA-V1 | Uploaded file name and hash match manifest | Valid result | Original file listed in manifest | `MATCHED` | ☐ |
| SHA-V2 | Filename exists but file content/hash differs | Valid result | Edit the file after creating the manifest | `MODIFIED` | ☐ |
| SHA-V3 | Manifest file is not uploaded | Valid result | Omit one expected file | `MISSING` | ☐ |
| SHA-V4 | Uploaded file is not listed in manifest | Valid result | Add an extra file | `UNEXPECTED` | ☐ |
| SHA-V5 | Duplicate filename creates an ambiguous match | Invalid result | Duplicate name in manifest or uploaded set | `INVALID` and duplicate warning | ☐ |
| SHA-V6 | Uploaded candidate cannot be hashed or has invalid hash | Invalid result | Candidate with hashing error | `INVALID` | ☐ |

## Implementation facts in this source snapshot

| Item | Implemented behaviour |
|---|---|
| Algorithm | SHA-256 via browser Web Crypto API |
| File processing | Client-side; files are not sent to the server by this feature |
| Supported file types | Any file type |
| Maximum individual file size | 1 GB |
| Hash comparison | Exact digest comparison after trimming whitespace, removing optional `0x`, and converting to lowercase |
| Valid digest format | 64 hexadecimal characters |
| Manifest schema | Version string beginning with `1.`; `files` array required |
| Manifest verification statuses | MATCHED, MODIFIED, MISSING, UNEXPECTED, INVALID |
| Exports | CSV and JSON |

**Scope note:** SHA-256 confirms byte-level equality against a known digest. It does not prove who created a file or that an unsigned manifest itself has not been changed.
