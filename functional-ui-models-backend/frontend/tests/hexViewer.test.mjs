import test from "node:test";
import assert from "node:assert/strict";
import {
  formatByteHex,
  formatBytesHex,
  formatOffsetHex,
  parseOffsetInput,
} from "../src/features/forensic-utilities/hex-viewer/utils/hex-format.ts";
import {
  byteToAsciiChar,
  formatBytesAscii,
  isPrintableAscii,
} from "../src/features/forensic-utilities/hex-viewer/utils/ascii-format.ts";
import {
  alignOffsetToRow,
  clampWindowOffset,
  computePageRange,
  DEFAULT_WINDOW_BYTES,
  getLastWindowOffset,
  getNextWindowOffset,
  getPrevWindowOffset,
  MAX_WINDOW_BYTES,
  normalizeSelectionRange,
  rangeContainsOffset,
} from "../src/features/forensic-utilities/hex-viewer/utils/byte-range.ts";
import {
  extractHexFileMetadata,
  MAX_COPY_SELECTION_BYTES,
  readHexWindow,
  readSelectionSlice,
  validateHexFile,
} from "../src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts";
import {
  focusHexByteCell,
  getHexArrowTargetOffset,
  planHexKeyboardNavigation,
} from "../src/features/forensic-utilities/hex-viewer/utils/keyboard-navigation.ts";
import {
  MAX_SEARCH_QUERY_BYTES,
  parseAsciiSearchQuery,
  parseHexSearchQuery,
  searchFileBytes,
} from "../src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts";
import {
  analyzeFileSignature,
  buildHexViewerNavigationRequest,
} from "../src/features/forensic-utilities/file-signature-analyzer/services/signature-detection.service.ts";

function makeMockFile(name, bytes, type = "", reportedSize = null) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const actualSize = reportedSize ?? buf.byteLength;
  const slices = [];

  return {
    name,
    size: actualSize,
    type,
    _slices: slices,
    slice(start = 0, end = actualSize) {
      const s = Math.max(0, start);
      const e = Math.min(actualSize, end);
      slices.push({ start: s, end: e });
      const sub = s < buf.length ? buf.subarray(s, Math.min(e, buf.length)) : new Uint8Array(0);
      return {
        async arrayBuffer() {
          return sub.slice().buffer;
        },
      };
    },
  };
}

// ---- Formatting ----

test("Formatting: uppercase HEX bytes, offsets, ASCII conversion, and partial rows", () => {
  assert.equal(formatByteHex(0), "00");
  assert.equal(formatByteHex(15), "0F");
  assert.equal(formatByteHex(255), "FF");
  assert.equal(formatOffsetHex(0), "00000000");
  assert.equal(formatOffsetHex(0x1a4), "000001A4");

  const sample = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x7f, 0x80]);
  assert.equal(formatBytesHex(sample), "FF D8 FF E0 00 10 4A 46 49 46 7F 80");
  assert.equal(isPrintableAscii(0x20), true);
  assert.equal(isPrintableAscii(0x7e), true);
  assert.equal(isPrintableAscii(0x1f), false);
  assert.equal(isPrintableAscii(0x7f), false);
  assert.equal(byteToAsciiChar(0x00), ".");
  assert.equal(byteToAsciiChar(0x4a), "J");
  assert.equal(formatBytesAscii(sample), "......JFIF..");

  // Partial final row range check (35 bytes with 16 bytes/row -> final row starts at 32, length 3)
  const range = computePageRange(32, 16, 35);
  assert.deepEqual(range, { start: 32, end: 35 });
});

test("Offset parsing validates hex, decimal, 0x prefixes, and out-of-range offsets", () => {
  assert.deepEqual(parseOffsetInput("0x10", "decimal", 100), { valid: true, offset: 16 });
  assert.deepEqual(parseOffsetInput("FF", "hex", 300), { valid: true, offset: 255 });
  assert.deepEqual(parseOffsetInput("42", "decimal", 100), { valid: true, offset: 42 });

  assert.equal(parseOffsetInput("100", "decimal", 100).valid, false);
  assert.equal(parseOffsetInput("-5", "decimal", 100).valid, false);
  assert.equal(parseOffsetInput("XYZ", "hex", 100).valid, false);
  assert.equal(parseOffsetInput("0", "hex", 0).valid, false);
});

// ---- File Reading ----

test("File reading: empty file, small file, multi-window navigation, end-of-file reads, invalid ranges", async () => {
  const emptyFile = makeMockFile("empty.bin", new Uint8Array(0));
  const emptyWin = await readHexWindow(emptyFile, 0, DEFAULT_WINDOW_BYTES);
  assert.equal(emptyWin.length, 0);
  assert.equal(emptyWin.bytes.byteLength, 0);
  await assert.rejects(() => readHexWindow(emptyFile, 1, 16), /out of bounds/i);

  // Multi-window file (10,000 bytes)
  const multiBytes = new Uint8Array(10000);
  for (let i = 0; i < multiBytes.length; i++) multiBytes[i] = i & 0xff;
  const multiFile = makeMockFile("data.bin", multiBytes, "application/octet-stream");

  const first = await readHexWindow(multiFile, 0, 4096);
  assert.equal(first.offset, 0);
  assert.equal(first.length, 4096);

  const nextOff = getNextWindowOffset(first.offset, 4096, multiFile.size);
  assert.equal(nextOff, 4096);
  const second = await readHexWindow(multiFile, nextOff, 4096);
  assert.equal(second.offset, 4096);
  assert.equal(second.length, 4096);
  assert.equal(second.bytes[0], 4096 & 0xff);

  assert.equal(getPrevWindowOffset(4096, 4096), 0);
  const lastOff = getLastWindowOffset(multiFile.size, 4096, 16);
  assert.equal(lastOff, alignOffsetToRow(10000 - 4096, 16));
  const last = await readHexWindow(multiFile, lastOff, 4096);
  assert.equal(last.offset + last.length, 10000);

  // Invalid byte ranges & malformed inputs
  await assert.rejects(() => readHexWindow(multiFile, -1, 16), /non-negative/i);
  await assert.rejects(() => readHexWindow(multiFile, 10000, 16), /exceeds file size/i);
  await assert.rejects(() => readHexWindow(multiFile, 0, MAX_WINDOW_BYTES + 1), /Window size/i);
  assert.equal(validateHexFile(null).valid, false);
});

// ---- Search ----

test("Search: HEX with spaces, invalid HEX, case-insensitive ASCII, multiple matches, cross-chunk boundaries, cancellation", async () => {
  // Invalid queries
  assert.equal(parseHexSearchQuery("").valid, false);
  assert.equal(parseHexSearchQuery("FF D").valid, false);
  assert.equal(parseHexSearchQuery("GG HH").valid, false);
  assert.equal(parseAsciiSearchQuery("").valid, false);

  const longQuery = "AA ".repeat(MAX_SEARCH_QUERY_BYTES + 2);
  assert.equal(parseHexSearchQuery(longQuery).valid, false);

  // Construct 40 bytes where "JPEG" spans offset 14..17 across a 16-byte chunk boundary!
  const payload = new Uint8Array(40);
  payload.set(new TextEncoder().encode("0123456789ABCD"), 0); // 0..13
  payload.set(new TextEncoder().encode("JPEG"), 14);          // 14..17 (crosses boundary 16!)
  payload.set(new TextEncoder().encode("____jpeg____"), 22);  // 26..29 lowercase match
  payload[35] = 0xff;
  payload[36] = 0xd8;
  payload[37] = 0xff;
  const file = makeMockFile("search.bin", payload);

  // HEX search with spaces
  const hexRes = await searchFileBytes(file, "hex", "FF D8 FF", { chunkSize: 16 });
  assert.deepEqual(hexRes.matches, [{ offset: 35, length: 3 }]);

  // Case-insensitive ASCII search crossing chunk boundary (chunkSize = 16)
  const asciiRes = await searchFileBytes(file, "ascii", "JpEg", { chunkSize: 16 });
  assert.deepEqual(asciiRes.matches, [
    { offset: 14, length: 4 },
    { offset: 26, length: 4 },
  ]);

  // No matches
  const noneRes = await searchFileBytes(file, "hex", "DE AD BE EF");
  assert.equal(noneRes.matches.length, 0);

  // Cancelled / stale search via AbortController
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () => searchFileBytes(file, "ascii", "jpeg", { signal: controller.signal }),
    (err) => err.name === "AbortError"
  );
});

// ---- Selection & Copying ----

test("Selection: single-byte, reversed multi-byte range, exact count, HEX/ASCII copy, and copy limit", async () => {
  const bytes = new Uint8Array([
    ...new TextEncoder().encode("0123ABCD"),
    0x00,
    0xff,
    ...new TextEncoder().encode("XYZ"),
  ]);
  const file = makeMockFile("sel.bin", bytes);

  const single = normalizeSelectionRange(4, 4, file.size);
  assert.deepEqual(single, { start: 4, end: 4 });
  const singleBytes = await readSelectionSlice(file, single.start, single.end);
  assert.equal(formatBytesHex(singleBytes), "41");
  assert.equal(formatBytesAscii(singleBytes), "A");

  // Reversed drag / Shift+click from offset 9 back to offset 4 -> bytes 4..9 ("ABCD\x00\xff", 6 bytes)
  const multi = normalizeSelectionRange(9, 4, file.size);
  assert.deepEqual(multi, { start: 4, end: 9 });
  assert.equal(multi.end - multi.start + 1, 6);
  const multiBytes = await readSelectionSlice(file, multi.start, multi.end);
  assert.equal(formatBytesHex(multiBytes), "41 42 43 44 00 FF");
  assert.equal(formatBytesAscii(multiBytes), "ABCD..");

  // Enforces bounded clipboard read cap
  const bigFile = makeMockFile("big.bin", bytes, "", MAX_COPY_SELECTION_BYTES + 100);
  await assert.rejects(
    () => readSelectionSlice(bigFile, 0, MAX_COPY_SELECTION_BYTES + 50),
    /copy limit/i
  );
});

// ---- Large-file performance & safety ----

test("Performance & safety: 500 MB file reads only 4 KB window via slice and sanitizes filename", async () => {
  const header = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const hugeFile = makeMockFile("../../evil\x00video.mp4", header, "video/mp4", 500 * 1024 * 1024);

  const meta = extractHexFileMetadata(hugeFile);
  assert.equal(meta.sanitizedFileName, "evilvideo.mp4");
  assert.equal(meta.extension, "mp4");

  const win = await readHexWindow(hugeFile, 0, DEFAULT_WINDOW_BYTES);
  assert.equal(win.offset, 0);
  assert.equal(hugeFile._slices.length, 1);
  assert.deepEqual(hugeFile._slices[0], { start: 0, end: DEFAULT_WINDOW_BYTES });
});

// ---- Integration with File Signature Analyzer ----

test("Integration: File Signature Analyzer hands off offset, length, and format for Hex Viewer highlighting", async () => {
  // Non-zero offset signature: POSIX TAR ("ustar" at offset 257, length 5)
  const tarBlock = new Uint8Array(512);
  tarBlock.set(new TextEncoder().encode("ustar"), 257);
  const tarFile = makeMockFile("backup.tar", tarBlock, "application/x-tar");

  const sigResult = await analyzeFileSignature(tarFile);
  assert.equal(sigResult.detectedFormatId, "tar");
  assert.equal(sigResult.signatureOffset, 257);

  const navReq = buildHexViewerNavigationRequest(tarFile, sigResult);
  assert.ok(navReq);
  assert.equal(navReq.file, tarFile);
  assert.equal(navReq.highlightOffset, 257);
  assert.equal(navReq.highlightLength, 5);
  assert.match(navReq.detectedFormat, /TAR/i);

  // When the entire 512-byte TAR fits inside the 4 KB window, offset 257 is visible at window 0;
  // for larger files (e.g. >4 KB), clampWindowOffset aligns to the 16-byte row containing 257 -> 256.
  assert.equal(clampWindowOffset(navReq.highlightOffset, tarFile.size, DEFAULT_WINDOW_BYTES, 16), 0);
  assert.equal(clampWindowOffset(navReq.highlightOffset, 16384, DEFAULT_WINDOW_BYTES, 16), 256);
  assert.equal(clampWindowOffset(32769, 65536, DEFAULT_WINDOW_BYTES, 16), 32768);

  // Signature highlight covers exact bytes 257..261
  assert.equal(rangeContainsOffset(256, navReq.highlightOffset, navReq.highlightLength), false);
  assert.equal(rangeContainsOffset(257, navReq.highlightOffset, navReq.highlightLength), true);
  assert.equal(rangeContainsOffset(261, navReq.highlightOffset, navReq.highlightLength), true);
  assert.equal(rangeContainsOffset(262, navReq.highlightOffset, navReq.highlightLength), false);
});

test("Hex keyboard navigation resolves arrow targets, row boundaries, file limits, and window boundaries", () => {
  // Direction deltas
  assert.equal(getHexArrowTargetOffset("ArrowRight", 15, 16), 16); // row wrap forward
  assert.equal(getHexArrowTargetOffset("ArrowLeft", 16, 16), 15); // row wrap backward
  assert.equal(getHexArrowTargetOffset("ArrowDown", 3, 16), 19);
  assert.equal(getHexArrowTargetOffset("ArrowUp", 19, 16), 3);
  assert.equal(getHexArrowTargetOffset("Enter", 3, 16), null);

  // File start / end / incomplete last row bounds
  assert.equal(planHexKeyboardNavigation(-1, 50, 0, 50), null);
  assert.equal(planHexKeyboardNavigation(50, 50, 0, 50), null);
  assert.equal(planHexKeyboardNavigation(3 + 16, 18, 0, 18), null);

  // Loaded-window boundaries (fileSize=10000, window [0..4095])
  assert.deepEqual(planHexKeyboardNavigation(4095, 10000, 0, 4096), {
    targetOffset: 4095,
    needsWindowLoad: false,
  });
  assert.deepEqual(planHexKeyboardNavigation(4096, 10000, 0, 4096), {
    targetOffset: 4096,
    needsWindowLoad: true,
  });

  // Backward across window boundary (window [4096..8191])
  assert.deepEqual(planHexKeyboardNavigation(4095, 10000, 4096, 4096), {
    targetOffset: 4095,
    needsWindowLoad: true,
  });
});

test("Hex keyboard focus moves with repeated navigation, Shift+Arrow selection, and post-window load", () => {
  function makeMockGridContainer(startOffset, length) {
    const tracker = { activeOffset: startOffset };
    const buttons = new Map();
    for (let i = startOffset; i < startOffset + length; i++) {
      buttons.set(`button[data-hex-offset="${i}"]`, {
        focus() {
          tracker.activeOffset = i;
        },
      });
    }
    return {
      tracker,
      querySelector(selector) {
        return buttons.get(selector) ?? null;
      },
    };
  }

  // Repeated ArrowRight + Shift+Arrow extension within window [0..63]
  const win1 = makeMockGridContainer(0, 64);
  const fileSize = 128;
  let anchor = 5;
  let selection = normalizeSelectionRange(anchor, 5, fileSize);

  // Step 1: plain ArrowRight (5 -> 6) resets anchor and focuses 6
  win1.tracker.activeOffset = 5;
  const right1 = getHexArrowTargetOffset("ArrowRight", win1.tracker.activeOffset, 16);
  const plan1 = planHexKeyboardNavigation(right1, fileSize, 0, 64);
  assert.equal(plan1.needsWindowLoad, false);
  anchor = plan1.targetOffset;
  selection = normalizeSelectionRange(anchor, plan1.targetOffset, fileSize);
  assert.equal(focusHexByteCell(win1, plan1.targetOffset), true);
  assert.equal(win1.tracker.activeOffset, 6);
  assert.deepEqual(selection, { start: 6, end: 6 });

  // Step 2: repeated Shift+ArrowRight from focused cell 6 -> 7 -> 8 extends range 6..8
  for (const expectedEnd of [7, 8]) {
    const next = getHexArrowTargetOffset("ArrowRight", win1.tracker.activeOffset, 16);
    const plan = planHexKeyboardNavigation(next, fileSize, 0, 64);
    selection = normalizeSelectionRange(anchor, plan.targetOffset, fileSize);
    assert.equal(focusHexByteCell(win1, plan.targetOffset), true);
    assert.equal(win1.tracker.activeOffset, expectedEnd);
    assert.deepEqual(selection, { start: 6, end: expectedEnd });
  }

  // Step 3: Shift+ArrowDown from row 0 col 8 -> offset 24 moves focus to 24 and extends 6..24
  const downTarget = getHexArrowTargetOffset("ArrowDown", win1.tracker.activeOffset, 16);
  const downPlan = planHexKeyboardNavigation(downTarget, fileSize, 0, 64);
  selection = normalizeSelectionRange(anchor, downPlan.targetOffset, fileSize);
  assert.equal(focusHexByteCell(win1, downPlan.targetOffset), true);
  assert.equal(win1.tracker.activeOffset, 24);
  assert.deepEqual(selection, { start: 6, end: 24 });

  // Step 4: Navigate past loaded-window end (byte 63 -> ArrowRight -> byte 64)
  win1.tracker.activeOffset = 63;
  const crossTarget = getHexArrowTargetOffset("ArrowRight", win1.tracker.activeOffset, 16);
  const crossPlan = planHexKeyboardNavigation(crossTarget, fileSize, 0, 64);
  assert.deepEqual(crossPlan, { targetOffset: 64, needsWindowLoad: true });
  // Before new window mounts, button[data-hex-offset="64"] is not yet in DOM
  assert.equal(focusHexByteCell(win1, crossPlan.targetOffset), false);

  // After window [64..127] loads & renders, pending focus moves to byte 64
  const win2 = makeMockGridContainer(64, 64);
  assert.equal(focusHexByteCell(win2, crossPlan.targetOffset), true);
  assert.equal(win2.tracker.activeOffset, 64);
});
