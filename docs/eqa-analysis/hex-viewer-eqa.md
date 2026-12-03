# Hex Viewer — EQA

Use this checklist to verify the Hex Viewer through the website.

| Test area | Test case | Expected result | Verified |
|---|---|---|---|
| File loading | Open a normal file (PNG, PDF, or TXT) | File opens and its bytes are displayed in hexadecimal and ASCII | ☐ |
| File loading | Open an empty file | Viewer handles it without crashing and shows an appropriate empty state | ☐ |
| File loading | Open a large file | Viewer remains responsive and displays the requested portion of the file | ☐ |
| Byte navigation | Move to the beginning and end of a file | Correct bytes and offsets are displayed | ☐ |
| Byte navigation | Enter a valid offset | Viewer jumps to the correct position | ☐ |
| Byte navigation | Enter an invalid or out-of-range offset | Invalid input is handled clearly; viewer does not crash | ☐ |
| Search | Search for a byte sequence that exists | Matching location is found and highlighted | ☐ |
| Search | Search for a sequence that does not exist | Viewer reports no match | ☐ |
| Selection | Select one or more bytes | Correct byte range is selected and the selection length is accurate | ☐ |
| Copy | Copy selected bytes | Clipboard contains the selected bytes in the expected format | ☐ |

## Overall result

- [ ] Pass
- [ ] Fail
- [ ] Blocked

**Evidence:** Add screenshots or notes for failed cases and important results.
