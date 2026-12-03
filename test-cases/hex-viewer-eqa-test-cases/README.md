# Hex Viewer: EQA test files

Test files for every equivalence class in `docs/eqa-analysis/hex-viewer-eqa.md`. Each `test-<EC ID>/` folder holds the test files, a zip of them when there is more than one, and a README with the expected and actual result.

The actual results come from running the project's own code on each test file.

The Hex Viewer EQA has no EC IDs, so the IDs HEX-L1 … HEX-C1 were given here, in the order of the doc's rows.

| EC ID | Equivalence class | Type | Expected result | Actual result |
|---|---|---|---|---|
| [HEX-L1](test-HEX-L1/) | File loading: Open a normal file (PNG, PDF, or TXT) | File loading | File opens and its bytes are displayed in hexadecimal and ASCII | Opened; first bytes 25 50 44 46 2D 31 2E 34 · "%PDF-1.4"<br>Opened; first bytes 89 50 4E 47 0D 0A 1A 0A · ".PNG...."<br>Opened; first bytes 48 65 78 20 76 69 65 77 · "Hex view" |
| [HEX-L2](test-HEX-L2/) | File loading: Open an empty file | File loading | Viewer handles it without crashing and shows an appropriate empty state | Opened without crashing; 0 bytes shown; offset box says "File is empty (0 bytes); no byte offset is valid." |
| [HEX-L3](test-HEX-L3/) | File loading: Open a large file | File loading | Viewer remains responsive and displays the requested portion of the file | Opened; reads 4,096 bytes at a time out of 21,397,543; last part also readable (4,096 bytes) |
| [HEX-N1](test-HEX-N1/) | Byte navigation: Move to the beginning and end of a file | Byte navigation | Correct bytes and offsets are displayed | Start: "START-OF-FILE" shown at offset 00000000 (correct). End: view stops at offset 0000280F, but the file ends at 00002819; the last 10 bytes ("END-OF-FILE") are not shown |
| [HEX-N2](test-HEX-N2/) | Byte navigation: Enter a valid offset | Byte navigation | Viewer jumps to the correct position | Jumped correctly: 0x100 → byte 00, 4096 → byte 00, 0x1FFF → byte FF, 1000 → byte E8 |
| [HEX-N3](test-HEX-N3/) | Byte navigation: Enter an invalid or out-of-range offset | Byte navigation | Invalid input is handled clearly; viewer does not crash | Rejected: "Offset 0x2000 is outside the file range (0x0 – 0x1FFF)."<br>Rejected: "Offset 99999 is outside the file range (0 – 8,191 bytes)."<br>Rejected: "Decimal offset must contain digits 0–9 only."<br>Rejected: "Hexadecimal offset must contain digits 0–9 and A–F only."<br>Rejected: "Enter a byte offset." |
| [HEX-S1](test-HEX-S1/) | Search: Search for a byte sequence that exists | Search | Matching location is found and highlighted | Found 1 match(es), first at offset 00000000<br>Found 1 match(es), first at offset 00000006 |
| [HEX-S2](test-HEX-S2/) | Search: Search for a sequence that does not exist | Search | Viewer reports no match | No match reported |
| [HEX-SL1](test-HEX-SL1/) | Selection: Select one or more bytes | Selection | Correct byte range is selected and the selection length is accurate | Selected offsets 7–21: 15 bytes, text "Mad-Eye Moody L" |
| [HEX-C1](test-HEX-C1/) | Copy: Copy selected bytes | Copy | Clipboard contains the selected bytes in the expected format | Copy HEX gives "48 65 6C 6C 6F"; Copy ASCII gives "Hello" |

## Sources

Photos come from the scikit-image sample images (`coffee.png` CC0, `rocket.jpg` and `astronaut.png` public domain). All other files were generated for these tests.
