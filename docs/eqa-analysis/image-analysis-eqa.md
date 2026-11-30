# Image Analysis — Equivalence Class Analysis (EQA)

**Basis:** supplied project ZIP `Mad-Eye-Moody-Lens-main (3)(2).zip` (source snapshot; confirm limits against the branch used for submission).  
**Rule:** one representative input per equivalence class. Keep invalid classes as separate tests.  
**Verified:** leave blank until the test is actually run.

## 1. File format

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| IMG-F1 | Supported JPEG/JPG | Valid | A normal `.jpg` image | Accepted for analysis | ☐ |
| IMG-F2 | Supported PNG | Valid | A normal `.png` image | Accepted for analysis | ☐ |
| IMG-F3 | Supported WEBP | Valid | A normal `.webp` image | Accepted for analysis | ☐ |
| IMG-F4 | Unsupported actual file content | Invalid | A text/PDF file renamed to `.jpg` | Rejected as unsupported image content | ☐ |

## 2. File size and presence

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| IMG-S1 | Non-empty file, at most 10 MB | Valid | Small supported image | Upload accepted | ☐ |
| IMG-S2 | Empty file | Invalid | Zero-byte file | Rejected | ☐ |
| IMG-S3 | File larger than 10 MB | Invalid | Supported image larger than 10 MB | Rejected with size-limit message | ☐ |

## 3. Image content

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| IMG-C1 | Decodable image within 40 million pixels | Valid | Normal image that opens correctly | Image analysis proceeds | ☐ |
| IMG-C2 | Corrupted or undecodable image | Invalid | Truncated/corrupt image file | Rejected as invalid image | ☐ |
| IMG-C3 | Image exceeds 40 million pixels | Invalid | Image over 40 MP but under 10 MB | Rejected by pixel limit | ☐ |

## 4. Face-detection outcome

These are valid image inputs. A missing face is not an invalid upload.

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| IMG-P1 | No face detected | Valid | Clear landscape/object image | Whole-image result is returned; no face score or face explanation | ☐ |
| IMG-P2 | One or more faces detected | Valid | Clear image containing a visible face | Whole-image result and face-manipulation check are returned; explanation may be available | ☐ |

## Implementation limits in this source snapshot

| Item | Implemented value |
|---|---|
| Accepted formats | JPEG, PNG, WEBP |
| Maximum file size | 10 MB |
| Maximum image dimensions by pixel count | 40,000,000 pixels |
| Face handling | Up to 4 detected faces |

**Keep the EQA focused:** do not add score/verdict classes. Model scores can vary and a specific real/fake verdict is not a stable expected result.
