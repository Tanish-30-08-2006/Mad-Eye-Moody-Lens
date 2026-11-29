# Image Metadata & EXIF Viewer — Equivalence Class Analysis (EQA)

**Source:** supplied project ZIP `Mad-Eye-Moody-Lens-main (3)(2).zip` (source snapshot).  
**Scope:** image selection/validation, metadata extraction, structured/raw views, GPS display, and JSON export.  
**Method:** one representative input per equivalence class. Keep invalid inputs separate. Leave `Verified` blank until tested.

## 1. File format

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| EXIF-F1 | JPEG/JPG with matching JPEG header | Valid | Normal `.jpg` photo | Accepted; format shown as JPEG | ☐ |
| EXIF-F2 | PNG with matching PNG header | Valid | Normal `.png` image | Accepted; format shown as PNG | ☐ |
| EXIF-F3 | WEBP with matching WEBP header | Valid | Normal `.webp` image | Accepted; format shown as WEBP | ☐ |
| EXIF-F4 | TIFF/TIF with matching TIFF header | Valid | Normal `.tif` or `.tiff` image | Accepted; format shown as TIFF | ☐ |
| EXIF-F5 | Unsupported extension and unknown file content | Invalid | PDF or text file | Rejected with unsupported-format message | ☐ |
| EXIF-F6 | Supported extension but unrecognised/mismatched header | Invalid | Text file renamed `.jpg` | Rejected as corrupt or invalid image format | ☐ |

## 2. File size and presence

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| EXIF-S1 | Non-empty image up to and including 50 MB | Valid | Ordinary small photo | Accepted for inspection | ☐ |
| EXIF-S2 | Empty file (0 bytes) | Invalid | Zero-byte file | Rejected with empty-file message | ☐ |
| EXIF-S3 | File larger than 50 MB | Invalid | Image over 50 MB | Rejected with size-limit message | ☐ |

## 3. Image decoding and dimensions

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| EXIF-I1 | Valid image that browser can decode | Valid | Ordinary viewable photo | Preview and natural dimensions are shown | ☐ |
| EXIF-I2 | File has recognised header but browser cannot decode dimensions | Limited/edge case | Truncated image retaining a valid magic header | File may pass header validation; preview/dimensions may be unavailable, while metadata parsing may show a warning or partial result | ☐ |

## 4. Embedded metadata availability

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| EXIF-M1 | Image contains EXIF/other supported metadata | Valid | Camera photo with metadata | Available tags appear in structured sections and raw-tag view | ☐ |
| EXIF-M2 | Image contains no readable embedded metadata | Valid | Screenshot or metadata-stripped image | Basic file information appears; camera/date/GPS fields remain empty or unavailable; no invalid-file error | ☐ |
| EXIF-M3 | Image contains only some metadata groups | Valid | Image with camera tags but no GPS, or vice versa | Available fields appear; absent groups show no-data state | ☐ |

## 5. GPS metadata

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| EXIF-G1 | Valid GPS coordinates with valid direction references | Valid | Photo with GPS tags | Decimal/DMS coordinates and map links are displayed | ☐ |
| EXIF-G2 | No GPS tags | Valid | Photo without location data | “No GPS” state is shown; no coordinates are fabricated | ☐ |
| EXIF-G3 | Incomplete or out-of-range GPS values | Invalid metadata | Test image with malformed GPS tags, if available | GPS is not displayed as valid coordinates | ☐ |

## 6. View, copy and export actions

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| EXIF-A1 | Structured sections view selected | Valid action | Load a metadata-bearing image; open Sections tab | Basic, camera, date, GPS, software and warning sections are shown | ☐ |
| EXIF-A2 | Raw tag view selected | Valid action | Open Raw Tag Inspection | Raw metadata is shown as formatted JSON | ☐ |
| EXIF-A3 | Copy raw JSON / copy metadata JSON | Valid action | Click the relevant Copy button | JSON is copied and success state is shown when clipboard access works | ☐ |
| EXIF-A4 | Export metadata JSON | Valid action | Click Export JSON Report | JSON report downloads and opens as valid JSON | ☐ |
| EXIF-A5 | Remove or replace selected image | Valid action | Remove image, then select another | Old preview/results clear; new image is inspected | ☐ |

## Implementation facts in this source snapshot

| Item | Implemented behaviour |
|---|---|
| Accepted formats | JPEG, PNG, WEBP, TIFF |
| Maximum file size | 50 MB |
| Empty files | Rejected |
| Format validation | File extension plus magic-byte detection |
| Metadata parser | `exifr` in browser |
| Metadata types | EXIF, IPTC, XMP, ICC, JFIF |
| Processing location | Client-side; no image upload to backend for this feature |
| GPS validation | Latitude −90 to +90; longitude −180 to +180; DMS components require minutes and seconds below 60 |
| Export | Structured JSON report; clipboard copy actions |

**Important:** missing EXIF, camera, date, GPS, or software tags are valid outcomes. Metadata presence/absence does not prove authenticity or manipulation. A malformed image header is rejected, but a file with a recognised header that fails later decoding may produce a partial result rather than a hard rejection.
