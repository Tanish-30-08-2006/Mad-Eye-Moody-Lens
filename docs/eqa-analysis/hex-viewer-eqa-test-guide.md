# Hex Viewer — EQA Test Guide

This guide explains how to check the Hex Viewer without needing to understand the implementation in depth.

## 1. What you need

- The project running locally.
- A few sample files: a PNG image, a PDF, a TXT file, and an empty file.
- One larger file if available.
- The EQA checklist: `hex-viewer-eqa.md`.

You can use ordinary files already on your computer. There is no need to create complicated binary samples.

## 2. Quick implementation check

Before testing, locate the Hex Viewer code and its test file.

From PowerShell:

```powershell
cd D:\DAIICT\MadEye-Moody-Lens

Get-ChildItem functional-ui-models-backend\frontend\src -Recurse -File |
  Select-String -Pattern "HexViewer|Hex Viewer|hex viewer"

Get-ChildItem functional-ui-models-backend\frontend\tests -Recurse -File |
  Select-String -Pattern "HexViewer|hex viewer|hexadecimal"
```

Open the matching component and test file. You only need to identify:
- Where a user selects or opens a file.
- Where the hex bytes and ASCII view are rendered.
- How the offset/jump control works.
- How search, selection, and copy work.

If a test case in the EQA does not match a feature the current viewer provides, note that rather than assuming the feature exists.

## 3. Prepare simple test files

Use files you already have:
- `sample.png` — checks a common image file.
- `sample.pdf` — checks a document file.
- `sample.txt` — makes the ASCII column easy to inspect.
- `empty.txt` — checks empty-file handling.

To create an empty file in a scratch folder:

```powershell
New-Item -ItemType Directory -Force .\eqa-hex-viewer
New-Item -ItemType File -Force .\eqa-hex-viewer\empty.txt
```

For a larger-file check, use a non-sensitive file that is already available locally. Avoid uploading private files to a public environment.

## 4. Run the website and test manually

Start the frontend using the project's normal development command. If you are unsure which command to use, check the `package.json` scripts in the frontend folder.

Then:

1. Open the website and navigate to the Hex Viewer.
2. Load `sample.txt`. Check that the displayed hex values correspond to the file contents and that readable characters appear in the ASCII column.
3. Load the PNG and PDF. Confirm the viewer can display their bytes.
4. Load `empty.txt`. Confirm the page shows a sensible empty state and does not crash.
5. Try jumping to offset `0`, then to another valid offset.
6. Try an invalid offset, such as text that is not a number or a position beyond the file.
7. Search for a short sequence that appears in `sample.txt`, then search for text that is not present.
8. Select a few bytes and use the copy action if available. Paste into a plain-text editor to check the result.
9. If you have a larger file, open it and check that the page remains responsive while navigating.

Record Pass, Fail, or Blocked in the EQA table. If a control is not present in the current implementation, mark the relevant case Blocked or Not Applicable and add a note.

## 5. Run the automated test

First inspect the test file name found in Step 2. If the project has a dedicated Hex Viewer test, run it from the frontend folder using the command below, replacing the filename with the actual test filename:

```powershell
cd D:\DAIICT\MadEye-Moody-Lens\functional-ui-models-backend\frontend
node --test tests\<actual-hex-viewer-test-file>.mjs
```

If no dedicated test exists, do not use the placeholder command. Record that an automated Hex Viewer test was not found.

## 6. Capture evidence

Take screenshots showing:
- A file open with both hex and ASCII columns visible.
- A successful offset jump.
- A search result or no-match result.
- The empty-file state or an invalid-offset response.

Save the screenshots in your project's EQA evidence folder, if one exists. Add a short note beside any failed or blocked case.

## 7. Finish the EQA

For each row:
- Tick Verified only after you have tried the case and observed the expected result.
- Record Fail if the actual result differs from the expected result.
- Record Blocked if the feature or test environment is unavailable.
- Add evidence filenames or brief notes where useful.

Do not mark a case as passed based only on reading the source code. Verify it in the running website or through an automated test.
