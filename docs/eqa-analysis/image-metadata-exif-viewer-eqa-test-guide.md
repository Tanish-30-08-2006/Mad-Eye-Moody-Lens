# Image Metadata & EXIF Viewer — Practical EQA Test Guide

Use this guide with `image-metadata-exif-viewer-eqa.md`. This feature works in the browser. Normal website testing does not require API calls or backend setup.

## Prepare a few test images

Keep the test set small:
- One camera photo with EXIF metadata.
- One screenshot or image with metadata removed.
- One image with GPS coordinates, if available.
- One ordinary JPG, PNG, WEBP and TIFF image (use only formats you can obtain easily).
- One empty file.
- One text/PDF file renamed `.jpg`.
- One image larger than 50 MB only if already available.

You do not need to manufacture malformed GPS data or a huge file for a basic demonstration. Mark those cases **Not tested** if no suitable sample is available.

# 1. File format — EXIF-F1 to EXIF-F6

1. Open **Image Metadata & EXIF Viewer**.
2. Upload a normal JPG. Confirm it is accepted and the detected format is JPEG (EXIF-F1).
3. Repeat with PNG and WEBP (EXIF-F2 and EXIF-F3).
4. If available, try a TIFF/TIF image (EXIF-F4).
5. Select a PDF or text file (EXIF-F5). It should be rejected as an unsupported extension.
6. Select a text file renamed `.jpg` (EXIF-F6). The extension appears supported, but the header bytes do not identify a valid image, so the file should be rejected.

The feature checks the file header rather than trusting only the extension. If your browser's file picker prevents selecting a test file, use a local copy with the changed extension.

# 2. File size and presence — EXIF-S1 to EXIF-S3

1. Upload an ordinary non-empty image below 50 MB (EXIF-S1). Confirm it is accepted.
2. Select a zero-byte file (EXIF-S2). Expect the empty-file validation message.
3. Only test an image larger than 50 MB if one is readily available (EXIF-S3). Expect the browser-side size-limit message.

Do not create a very large file just for this test.

# 3. Image decoding and dimensions — EXIF-I1 and EXIF-I2

1. Upload a normal image that opens correctly (EXIF-I1). Confirm the preview and width/height appear.
2. EXIF-I2 is an edge case: use a truncated/corrupt image that still begins with a recognised JPEG/PNG/WEBP/TIFF header, if you already have one. The header check may accept it, while browser decoding may fail. In the current code, failure to decode dimensions is non-fatal; metadata parsing can still return a partial result or a parsing warning.

Do not expect every damaged file to be rejected at the upload stage. Record what the page actually displays.

# 4. Embedded metadata — EXIF-M1 to EXIF-M3

1. Upload a camera photo with metadata (EXIF-M1). Check the Basic File section and, where available, Camera, Date, GPS and Software sections.
2. Upload a screenshot or metadata-stripped image (EXIF-M2). Basic file information should still be displayed. Missing camera/GPS/date fields are normal and should not cause an invalid-file error.
3. Upload an image that contains only some metadata groups (EXIF-M3), if available. Confirm that existing fields are displayed and absent fields remain empty/unavailable.

A simple way to demonstrate the distinction is to compare a camera photo with a screenshot. The screenshot commonly has fewer embedded tags.

# 5. GPS metadata — EXIF-G1 to EXIF-G3

1. If you have a photo containing GPS tags, upload it (EXIF-G1). Confirm the page displays coordinates and map links.
2. Upload an image without GPS (EXIF-G2). Confirm the page shows the “No GPS” state and does not show made-up coordinates.
3. EXIF-G3 requires a file with malformed GPS tags. This is difficult to prepare manually. Skip it unless you already have a suitable test image. The GPS parser rejects incomplete coordinates and coordinates outside latitude/longitude ranges; invalid GPS should not be presented as a valid location.

Do not share a private photo's GPS coordinates in screenshots submitted publicly. Blur them if necessary.

# 6. Tabs, copy and export — EXIF-A1 to EXIF-A5

1. With a metadata-bearing image loaded, check the **Forensic Analysis Sections** tab (EXIF-A1).
2. Open **Raw Tag Inspection** (EXIF-A2). Confirm raw tags appear in formatted JSON.
3. Click **Copy Raw JSON** and confirm the button shows a copied state (EXIF-A3). Also try **Copy JSON** in the export panel.
4. Click **Export JSON Report** (EXIF-A4). Open the downloaded file and confirm it is valid JSON with file information and metadata sections.
5. Remove the image (EXIF-A5). Confirm the preview and results clear. Select a different image and confirm new metadata is shown.

Clipboard tests depend on browser permission/security context. If copying is blocked, record that separately rather than treating metadata extraction itself as failed.

## What to record

For each attempted class, record **Pass**, **Fail**, or **Not tested** in your notes. Capture a screenshot of the upload result, metadata section, validation message, raw JSON, or downloaded report as appropriate. Tick `Verified` only after observing the expected behaviour.

## Smallest useful demonstration

If time is limited, demonstrate these:
1. Upload a camera photo and show the detected format, dimensions and available EXIF fields.
2. Upload a screenshot/metadata-stripped image and show that missing metadata is not an error.
3. Open Raw Tag Inspection.
4. Export the metadata JSON report and open it.
5. Upload a text file renamed `.jpg` and show that the header check rejects it.

**No API testing is required.** The feature README and implementation both describe this as a client-side utility; image bytes and extracted metadata are not sent to the FastAPI backend.
