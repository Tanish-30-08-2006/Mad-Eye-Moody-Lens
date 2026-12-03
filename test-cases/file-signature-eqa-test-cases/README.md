# File Signature Analyzer: EQA test files

Test files for every equivalence class in `docs/eqa-analysis/file-signature-analyzer-eqa.md`. Each `test-<EC ID>/` folder holds the test files, a zip of them when there is more than one, and a README with the expected and actual result.

The actual results come from running the project's own code on each test file.

| EC ID | Equivalence class | Type | Expected result | Actual result |
|---|---|---|---|---|
| [SIG-F1](test-SIG-F1/) | Recognised file with matching extension | Valid | File type is identified; extension/signature match | MATCH · PNG Image · signature at offset 0 |
| [SIG-F2](test-SIG-F2/) | Recognised file with mismatched extension | Valid warning | Content is identified as PNG; extension mismatch warning is shown | EXTENSION MISMATCH · PNG Image · signature at offset 0 · extension: Mismatch, MIME: Mismatch |
| [SIG-F3](test-SIG-F3/) | Recognised container with ambiguous subtype | Valid / cautious result | Classified as a possible container subtype where exact subtype cannot be established | POSSIBLE CONTAINER FORMAT · ZIP / ZIP-Based Container · signature at offset 0 · structure checked, no problems |
| [SIG-F4](test-SIG-F4/) | Unknown binary content | Unknown | Unknown file type is reported without a false identification | UNKNOWN FORMAT · Unknown Binary / Unrecognized Format |
| [SIG-F5](test-SIG-F5/) | Empty or insufficient signature bytes | Invalid / insufficient data | `INSUFFICIENT DATA` is reported | INSUFFICIENT DATA · Insufficient Data (Empty File)<br>INSUFFICIENT DATA · Insufficient Data / Truncated Header |
| [SIG-S1](test-SIG-S1/) | Signature at the standard file offset | Valid | Signature is detected at its expected offset | MATCH · JPEG Image · signature at offset 0<br>MATCH · PDF Document · signature at offset 0<br>MATCH · PNG Image · signature at offset 0 |
| [SIG-S2](test-SIG-S2/) | Signature located at a supported non-zero offset | Valid | Signature is detected at the relevant offset | MATCH · PDF Document (Non-Zero Offset) · signature at offset 132<br>MATCH · DICOM Medical Image · signature at offset 128<br>MATCH · POSIX TAR Archive (ustar) · signature at offset 257 |
| [SIG-S3](test-SIG-S3/) | Misleading signature-like bytes inside file content | Invalid match | No false MP4 identification | UNKNOWN FORMAT · Unknown Binary / Unrecognized Format |
| [SIG-S4](test-SIG-S4/) | Truncated or structurally malformed container | Invalid | Reported as insufficient/invalid; not accepted as a valid structured file | MATCH · ZIP / ZIP-Based Container · signature at offset 0 · warning: the ZIP's internal structure is broken<br>INSUFFICIENT DATA · Insufficient Data / Truncated Header · warning: the MP4 header is cut off<br>MATCH · PNG Image · signature at offset 0 · warning: the file is cut off before the full PNG header |
| [SIG-S5](test-SIG-S5/) | Valid structured container | Valid | Container structure is checked before subtype classification | POSSIBLE CONTAINER FORMAT · ZIP / ZIP-Based Container · signature at offset 0 · structure checked, no problems<br>MATCH · ZIP / ZIP-Based Container · signature at offset 0 · structure checked, no problems |
| [SIG-I1](test-SIG-I1/) | Normal file within inspection limits | Valid | Signature inspection completes | MATCH · PDF Document · signature at offset 0 |
| [SIG-I2](test-SIG-I2/) | Large file | Valid | Inspected using bounded file reads; entire payload is not loaded unnecessarily | MATCH · PNG Image · signature at offset 0 · read 65,536 of 21,397,777 bytes |
| [SIG-I3](test-SIG-I3/) | Oversized or malformed input | Invalid | Handled safely with an error; no crash | Rejected safely: "File size (3.00 GB) exceeds the 2.00 GB inspection limit."<br>Rejected safely: "Invalid input: expected a browser File object." |
| [SIG-R1](test-SIG-R1/) | Extension, MIME and detected content agree | Valid result | Match status and signature details are displayed | MATCH · PNG Image · signature at offset 0 |
| [SIG-R2](test-SIG-R2/) | Extension or MIME conflicts with detected content | Valid warning | Correct mismatch warning is displayed | EXTENSION MISMATCH · PNG Image · signature at offset 0 · extension: Mismatch, MIME: Mismatch<br>MIME MISMATCH · PNG Image · signature at offset 0 · extension: Match, MIME: Mismatch |
| [SIG-R3](test-SIG-R3/) | Open detected signature in Hex Viewer | Valid action | Hex Viewer opens with the correct offset/length and signature bytes highlighted | MATCH · DICOM Medical Image · signature at offset 128 · Hex Viewer opens at offset 128, highlighting 4 bytes |

## Sources

Photos come from the scikit-image sample images (`coffee.png` CC0, `rocket.jpg` and `astronaut.png` public domain). All other files were generated for these tests.
