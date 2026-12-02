# File Signature Analyzer — Practical EQA Test Guide

Use this guide with `file-signature-analyzer-eqa.md`. Test through the website first. Use a direct unit test or browser console only when the UI cannot expose the required edge case.

## 1. Inspect the implementation before preparing files

Open the project in VS Code and inspect these areas in `functional-ui-models-backend/frontend/`:

1. Find the File Signature Analyzer page/component and identify:
   - accepted input type and file picker/dropzone behaviour;
   - file size or read limits;
   - the function that reads signature bytes;
   - the signature registry/rules and any special offsets;
   - structural validators for ZIP, MP4/ISO-BMFF, RIFF and other containers;
   - extension/MIME comparison and warning rules;
   - the action that opens Hex Viewer and passes highlight offset/length.
2. Open `tests/fileSignatureAnalyzer.test.mjs`. Use the test names as a checklist of implemented behaviour.
3. Open the Hex Viewer route/state handling to see which offset and length are passed from the analyzer.
4. Record numeric limits from source. Do not infer a limit from a test filename or another feature.

Useful PowerShell commands from the repository root:

```powershell
cd D:\DAIICT\MadEye-Moody-Lens
Get-ChildItem functional-ui-models-backend\frontend\src -Recurse -File |
  Select-String -Pattern "FileSignature|signature|magic byte|Open in Hex"
Get-Content functional-ui-models-backend\frontend\tests\fileSignatureAnalyzer.test.mjs
```

If paths differ on your branch, search by the test filename and component/function names instead of assuming the paths above.

## 2. Prepare a small, reliable test set

Prefer genuine sample files already available in the repository or created by trusted tools. Keep an untouched original and make renamed copies for mismatch tests.

| Purpose | Prepare this input | How to prepare it |
|---|---|---|
| Matching signature | Genuine PNG, JPEG or PDF | Use an ordinary valid file |
| Extension mismatch | Copy a genuine PNG and rename the copy to `sample.jpg` | Rename only; do not edit its bytes |
| Unknown binary | Small file containing random bytes | Create with the Python snippet below |
| Empty input | Zero-byte file | Create with `New-Item` |
| Truncated signature | File containing only the first few bytes of a known header | Create with the Python snippet below |
| Non-zero offset | Genuine TAR or DICOM sample; alternatively a PDF with a preamble if supported | Prefer a real sample; do not assume a hand-written stub is structurally valid |
| Container validation | Genuine ZIP, DOCX or EPUB | Create/open it with the normal application; do not just write `PK` bytes |
| MP4 structure | Genuine MP4 video | Use a small valid MP4; a text file containing `ftyp` is not a valid test |
| Large-file read | Large file with a known signature at the start | Use a copy of a valid sample padded with data; keep within the configured inspection limit |

### Create simple fixtures with PowerShell

Run from a scratch folder, not inside the source tree:

```powershell
New-Item -ItemType Directory -Force .\eqa-signature-fixtures | Out-Null
Set-Location .\eqa-signature-fixtures
New-Item -ItemType File -Force .\empty.bin | Out-Null
```

Create an unknown binary and a deliberately truncated PNG header:

```powershell
@'
from pathlib import Path
Path("unknown.bin").write_bytes(bytes.fromhex("13 57 9B DF 02 46 8A CE"))
Path("truncated.png").write_bytes(bytes.fromhex("89 50 4E 47 0D"))
'@ | Set-Content .\make_fixtures.py
python .\make_fixtures.py
```

These are deliberately small edge-case fixtures, not valid images. The truncated PNG should produce insufficient/invalid data, not a successful PNG result.

### Create the extension mismatch case

Copy a real PNG into the fixture folder and rename only the copy:

```powershell
Copy-Item "C:\path\to\real-image.png" ".\mismatch.jpg"
```

Keep the original `.png` as the matching case. Do not use a screenshot saved by an editor if it silently changes the file format.

## 3. Run the EQA cases through the website

1. Start the frontend using the project's normal development command.
2. Open the File Signature Analyzer.
3. Upload the genuine sample file.
4. Confirm the detected format, signature bytes/offset, extension comparison and MIME comparison.
5. Upload the renamed PNG. Confirm that the content is still detected as PNG and the extension mismatch is reported.
6. Upload `unknown.bin`, `empty.bin` and `truncated.png`. Confirm the correct unknown or insufficient-data state; no false format should be displayed.
7. Test a genuine structured container (ZIP/DOCX/EPUB) and a genuine MP4 if available. Confirm structural classification rather than relying only on a short magic-byte match.
8. For a large file, confirm inspection completes without loading the entire file into memory or freezing the page.

Do not use a particular MIME string or guessed result label as the pass condition. Compare the result with the behaviour implemented in the source and test suite.

## 4. Verify the Hex Viewer hand-off

1. Upload a genuine file with a recognised signature.
2. Select **Open in Hex Viewer**.
3. Confirm the Hex Viewer opens on the same file.
4. Check that the signature bytes are highlighted at the correct offset and for the correct length.
5. Compare the displayed offset with the analyzer's signature details.
6. Repeat with a signature at a non-zero offset if a suitable fixture is available.

A successful navigation without the correct highlight is not a full pass for SIG-R3.

## 5. Automated verification

From `functional-ui-models-backend/frontend`:

```powershell
cd D:\DAIICT\MadEye-Moody-Lens\functional-ui-models-backend\frontend
node --test tests/fileSignatureAnalyzer.test.mjs
```

This confirms existing unit coverage passes. It does not replace manual upload and Hex Viewer hand-off checks.

## 6. Evidence and marking

For each EQA row actually tested, save one screenshot showing the input and result/message. For Hex Viewer hand-off, capture the highlighted bytes and offset. For large-file behaviour, note the file size and whether the page remained responsive.

Tick `Verified` only after observing the expected result. If the browser UI blocks an input before the analyzer receives it, record that as a frontend validation observation; do not claim that the deeper signature parser was tested.

## Website vs automated test

| Class | Website test | Automated test useful? |
|---|---|---|
| SIG-F1 to SIG-F2 | Yes | Yes |
| SIG-F3 / SIG-S5 | Yes, with genuine containers | Yes |
| SIG-F4 to SIG-F5 | Yes | Yes |
| SIG-S2 to SIG-S4 | Where a suitable sample exists | Yes |
| SIG-I1 to SIG-I3 | Yes, where practical | Yes |
| SIG-R1 to SIG-R3 | Yes; especially the Hex Viewer hand-off | Yes |

**Important:** Existing tests cover selected signature families and edge cases, not every file format. Keep the EQA limited to implemented behaviour and verify numeric limits directly in the current branch.
