# File Signature Analyzer — Equivalence Class Analysis (EQA)

**Basis:** implemented File Signature Analyzer test coverage and recorded project behaviour. Confirm exact limits against the branch used for submission.  
**Rule:** one representative input per class. Keep invalid/unknown outcomes separate.  
**Verified:** leave blank until the test is actually run.

## 1. File identity and signature

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SIG-F1 | Recognised file with matching extension | Valid | Genuine PNG named `sample.png` | File type is identified; extension/signature match | ☐ |
| SIG-F2 | Recognised file with mismatched extension | Valid warning | Genuine PNG renamed `sample.jpg` | Content is identified as PNG; extension mismatch warning is shown | ☐ |
| SIG-F3 | Recognised container with ambiguous subtype | Valid / cautious result | DOCX or EPUB file | Classified as a possible container subtype where exact subtype cannot be established | ☐ |
| SIG-F4 | Unknown binary content | Unknown | Small random binary file with an unknown extension | Unknown file type is reported without a false identification | ☐ |
| SIG-F5 | Empty or insufficient signature bytes | Invalid / insufficient data | Zero-byte file or truncated signature header | `INSUFFICIENT DATA` is reported | ☐ |

## 2. Signature structure and offset

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SIG-S1 | Signature at the standard file offset | Valid | Genuine PNG, JPEG or PDF | Signature is detected at its expected offset | ☐ |
| SIG-S2 | Signature located at a supported non-zero offset | Valid | TAR, DICOM or PDF with a preamble | Signature is detected at the relevant offset | ☐ |
| SIG-S3 | Misleading signature-like bytes inside file content | Invalid match | Ordinary file containing `ftyp` only in the middle of its payload | No false MP4 identification | ☐ |
| SIG-S4 | Truncated or structurally malformed container | Invalid | Truncated PNG/MP4 header or malformed ZIP structure | Reported as insufficient/invalid; not accepted as a valid structured file | ☐ |
| SIG-S5 | Valid structured container | Valid | Genuine ZIP archive or supported OOXML/EPUB file | Container structure is checked before subtype classification | ☐ |

## 3. File input and inspection limits

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SIG-I1 | Normal file within inspection limits | Valid | Ordinary supported file | Signature inspection completes | ☐ |
| SIG-I2 | Large file | Valid | Large file with a known signature near its beginning | Inspected using bounded file reads; entire payload is not loaded unnecessarily | ☐ |
| SIG-I3 | Oversized or malformed input | Invalid | File exceeding the implementation's configured limit, or a non-File value in a unit test | Handled safely with an error; no crash | ☐ |

## 4. Result and Hex Viewer hand-off

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| SIG-R1 | Extension, MIME and detected content agree | Valid result | Genuine PNG with `.png` extension and matching browser MIME | Match status and signature details are displayed | ☐ |
| SIG-R2 | Extension or MIME conflicts with detected content | Valid warning | PNG renamed `.jpg`, or matching extension with conflicting browser MIME | Correct mismatch warning is displayed | ☐ |
| SIG-R3 | Open detected signature in Hex Viewer | Valid action | Recognised file with a signature offset | Hex Viewer opens with the correct offset/length and signature bytes highlighted | ☐ |

## Implementation notes

- Detection uses file-signature/magic-byte inspection, not the filename extension alone.
- Tested signature families include JPEG, PNG, PDF, ZIP, MP4, RIFF subtypes (WebP/WAV/AVI), TIFF, TAR, DICOM, EBML (WebM/MKV), and conservative JSON/XML handling.
- Some formats require structural validation; a short matching byte sequence alone is not sufficient.
- Large files are inspected using bounded `File.slice()` reads.
- No numeric maximum file size is stated here because the available implementation/test evidence does not establish the configured threshold.

**Keep the EQA focused:** do not add a separate class for every extension. Use genuine structured samples where internal structure is validated. An unknown file is not a failure when the expected outcome is an explicit unknown classification.
