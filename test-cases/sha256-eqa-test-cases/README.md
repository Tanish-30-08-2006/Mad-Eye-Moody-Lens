# SHA-256 Generator & Comparator: EQA test files

Test files for every equivalence class in `docs/eqa-analysis/sha256-generator-comparator-eqa.md`. Each `test-<EC ID>/` folder holds the test files, a zip of them when there is more than one, and a README with the expected and actual result.

The actual results come from running the project's own code on each test file.

| EC ID | Equivalence class | Type | Expected result | Actual result |
|---|---|---|---|---|
| [SHA-G1](test-SHA-G1/) | Non-empty file of any file type, up to 1 GB | Valid | SHA-256 hash is generated | Hash generated: 95a05bd271e7…beaec8<br>Hash generated: 33273c41ee42…273ded<br>Hash generated: 2e7a36eee756…4890ad |
| [SHA-G2](test-SHA-G2/) | Empty file (0 bytes) | Valid | Empty-input SHA-256 hash is generated | Hash generated: e3b0c44298fc…52b855 |
| [SHA-G3](test-SHA-G3/) | File larger than 1 GB | Invalid | Hashing fails with browser size-limit error | Rejected: File exceeds the 1 GB client-side browser memory limit (1.10 GB). |
| [SHA-B1](test-SHA-B1/) | One file queued | Valid | File appears in queue and can be hashed | Hash generated: 2e7a36eee756…4890ad |
| [SHA-B2](test-SHA-B2/) | Multiple files queued | Valid | Each file is hashed; results are shown separately | Hash generated: 2e7a36eee756…4890ad<br>Hash generated: 95a05bd271e7…beaec8<br>Hash generated: 33273c41ee42…273ded |
| [SHA-B3](test-SHA-B3/) | Remove or clear queued files | Valid action | Selected queue updates/clears | Not run here: queue buttons must be checked on the website |
| [SHA-O1](test-SHA-O1/) | File with known content | Valid | Hash equals the known SHA-256 value for `abc` | Hash matches the known value for 'abc' |
| [SHA-O2](test-SHA-O2/) | Export completed hashes as CSV | Valid action | CSV downloads and contains filename and hash | CSV produced with file name and hash (saved as sha-o2-actual-export.csv) |
| [SHA-O3](test-SHA-O3/) | Export completed hashes as JSON | Valid action | JSON downloads and contains file/hash data | JSON produced with file name and hash (saved as sha-o3-actual-export.json) |
| [SHA-P1](test-SHA-P1/) | Valid 64-character hexadecimal hash | Valid | Accepted for comparison | Accepted |
| [SHA-P2](test-SHA-P2/) | Valid hash with uppercase letters, spaces around it, or `0x` prefix | Valid | Normalized and accepted | Accepted after normalising (0x removed, lower case) |
| [SHA-P3](test-SHA-P3/) | Empty hash field | Invalid | Validation message says hash cannot be empty | Rejected: "Hash A cannot be empty." |
| [SHA-P4](test-SHA-P4/) | Hash shorter or longer than 64 characters | Invalid | Validation message says exactly 64 characters are required | Rejected: "Hash A must be exactly 64 hexadecimal characters (currently 63)." |
| [SHA-P5](test-SHA-P5/) | 64 characters containing non-hex characters | Invalid | Validation message says only hexadecimal characters are allowed | Rejected: "Hash A contains invalid characters (z). Only 0-9 and a-f are permitted." |
| [SHA-C1](test-SHA-C1/) | Two valid hashes are identical after normalization | Valid result | Match result is displayed | Match shown |
| [SHA-C2](test-SHA-C2/) | Two valid hashes are different | Valid result | No-match result is displayed | No match shown |
| [SHA-C3](test-SHA-C3/) | At least one pasted hash is invalid | Invalid input | Invalid-hash result is displayed | Invalid hash shown: "Hash B must be exactly 64 hexadecimal characters (currently 43)." |
| [SHA-F1](test-SHA-F1/) | Two files contain identical bytes | Valid result | Hashes match | Hashes match |
| [SHA-F2](test-SHA-F2/) | Two files have different bytes | Valid result | Hashes do not match | Hashes do not match |
| [SHA-M1](test-SHA-M1/) | Valid JSON manifest with schema version 1.x and a `files` array | Valid | Manifest is loaded and file count is shown | Loaded: 2 file(s) |
| [SHA-M2](test-SHA-M2/) | Empty manifest text | Invalid/empty input | No manifest is loaded; no error is required while empty | No manifest loaded, no error shown (the page skips checking while the box is empty) |
| [SHA-M3](test-SHA-M3/) | Malformed JSON | Invalid | Parse error is displayed | Rejected: "Malformed JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)" |
| [SHA-M4](test-SHA-M4/) | JSON is not an object or has no `files` array | Invalid | Manifest is rejected | Rejected: "Manifest must be a valid JSON object."<br>Rejected: "Manifest must contain a 'files' array." |
| [SHA-M5](test-SHA-M5/) | Unsupported schema version | Invalid | Unsupported-version error is displayed | Rejected: "Unsupported schema version: "2.0". Expected "1.0" or "1.0.0"." |
| [SHA-M6](test-SHA-M6/) | Manifest entry has missing filename or invalid/missing hash | Invalid | Manifest is rejected | Rejected: "Entry 1 is missing a valid 'filename'."<br>Rejected: "Entry "evidence.txt" has an invalid SHA-256 hash (must be 64 hexadecimal characters)." |
| [SHA-M7](test-SHA-M7/) | Duplicate filenames in manifest | Valid with warning | Duplicate-filename warning is displayed | Loaded: 2 file(s); warning: "Warning: Manifest contains duplicate file entry "evidence.txt"." |
| [SHA-V1](test-SHA-V1/) | Uploaded file name and hash match manifest | Valid result | `MATCHED` | sha-v1-evidence.txt: MATCHED |
| [SHA-V2](test-SHA-V2/) | Filename exists but file content/hash differs | Valid result | `MODIFIED` | sha-v2-evidence.txt: MODIFIED |
| [SHA-V3](test-SHA-V3/) | Manifest file is not uploaded | Valid result | `MISSING` | sha-v3-evidence.txt: MATCHED; sha-v3-photo.jpg: MISSING |
| [SHA-V4](test-SHA-V4/) | Uploaded file is not listed in manifest | Valid result | `UNEXPECTED` | sha-v4-evidence.txt: MATCHED; sha-v4-extra-file.txt: UNEXPECTED |
| [SHA-V5](test-SHA-V5/) | Duplicate filename creates an ambiguous match | Invalid result | `INVALID` and duplicate warning | sha-v5-evidence.txt: INVALID; warning: duplicate file name |
| [SHA-V6](test-SHA-V6/) | Uploaded candidate cannot be hashed or has invalid hash | Invalid result | `INVALID` | sha-v6-evidence.txt: INVALID |

## Sources

Photos come from the scikit-image sample images (`coffee.png` CC0, `rocket.jpg` and `astronaut.png` public domain). All other files were generated for these tests.
