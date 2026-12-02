import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMimeType, compareBrowserMime } from "../src/features/forensic-utilities/file-signature-analyzer/utils/mime-matcher.ts";
import { validateHexFile, readHexWindow, readSelectionSlice, extractHexFileMetadata, MAX_HEX_FILE_BYTES } from "../src/features/forensic-utilities/hex-viewer/services/hex-reader.service.ts";
import { MAX_WINDOW_BYTES } from "../src/features/forensic-utilities/hex-viewer/utils/byte-range.ts";
import { parseHexSearchQuery, parseAsciiSearchQuery, searchFileBytes, MAX_SEARCH_SCAN_BYTES } from "../src/features/forensic-utilities/hex-viewer/services/hex-search.service.ts";
import { hashFile, computeBufferHash, MAX_BROWSER_FILE_SIZE } from "../src/features/forensic-utilities/sha256/services/sha256.service.ts";

function file(bytes, extra = {}) {
  const data = Uint8Array.from(bytes);
  return { name: "sample.bin", type: "", size: data.length,
    slice: (start, end) => ({ arrayBuffer: async () => data.slice(start, end).buffer }), ...extra };
}

test("forensic file validation and MIME comparison preserve limits and reject malformed inputs", async () => {
  assert.equal(normalizeMimeType(" IMAGE/JPG ; charset=binary "), "image/jpeg");
  assert.equal(normalizeMimeType("invalid"), "");
  assert.equal(normalizeMimeType(null), "");
  assert.deepEqual(compareBrowserMime("", ["image/png"]), {
    normalizedBrowserMime: "", isReported: false, isGeneric: false, matchesDetected: false,
  });
  assert.equal(compareBrowserMime("binary/octet-stream", ["image/png"]).isGeneric, true);
  assert.equal(compareBrowserMime("application/octet-stream", ["image/png"]).isGeneric, true);
  const callable = Object.assign(function candidate() {}, { size: 1, slice: () => ({ arrayBuffer: async () => new ArrayBuffer(1) }) });
  for (const bad of [null, {}, callable, file([], { name: 12 }), file([], { size: "1" }),
    file([], { size: NaN }), file([], { size: -1 }), file([], { slice: null }), file([], { size: Infinity })])
    assert.equal(validateHexFile(bad).valid, false);
  assert.equal(validateHexFile(file([], { size: MAX_HEX_FILE_BYTES })).valid, true);
  assert.equal(validateHexFile(file([], { size: MAX_HEX_FILE_BYTES + 1 })).valid, false);
  assert.equal(extractHexFileMetadata(file([], { type: "image/png" })).browserMimeType, "image/png");
  assert.equal(extractHexFileMetadata(file([])).browserMimeType, "");
  await assert.rejects(readHexWindow(null, 0));
  await assert.rejects(readHexWindow(file([1], { name: 12 }), 0), /File.slice/);
  for (const size of [0, -1, 0.5, MAX_WINDOW_BYTES + 1]) await assert.rejects(readHexWindow(file([1]), 0, size));
  assert.equal((await readHexWindow(file([1]), 0, MAX_WINDOW_BYTES)).length, 1);
  await assert.rejects(readSelectionSlice(null, 0, 0));
  await assert.rejects(readSelectionSlice(file([1], { name: 12 }), 0, 0), /File.slice/);
  for (const [start, end] of [[-1, 0], [0.5, 1], [0, 0.5], [1, 0], [3, 3]])
    await assert.rejects(readSelectionSlice(file([1, 2, 3]), start, end));
  await assert.rejects(readSelectionSlice(file([]), 0, 0));
  assert.deepEqual(await readSelectionSlice(file([1, 2, 3]), 1, 20, 2), new Uint8Array([2, 3]));
  await assert.rejects(readSelectionSlice(file([1, 2, 3]), 0, 2, 2));
});

test("binary search handles query, scan and match limits and cancellation", async () => {
  for (const query of ["", "0x", "AA 0x", "zz00", "00zz"])
    assert.equal(parseHexSearchQuery(query).valid, false);
  assert.equal(parseHexSearchQuery("aa".repeat(128)).valid, true);
  assert.deepEqual(parseHexSearchQuery(" 0x01  ,  23AB ").bytes, new Uint8Array([1, 35, 171]));
  assert.deepEqual((await searchFileBytes(file([65]), "hex", "41")).matches, [{ offset: 0, length: 1 }]);
  assert.deepEqual((await searchFileBytes(file([64, 96]), "ascii", "@")).matches, [{ offset: 0, length: 1 }]);
  assert.equal(parseAsciiSearchQuery("a".repeat(128)).valid, true);
  assert.equal(parseAsciiSearchQuery("a".repeat(129)).valid, false);
  assert.equal(parseAsciiSearchQuery("").valid, false);
  await assert.rejects(searchFileBytes(null, "hex", "ff"));
  await assert.rejects(searchFileBytes(file([1], { name: 12 }), "hex", "01"), /File.slice/);
  await assert.rejects(searchFileBytes(file([1]), "hex", "bad input"));
  assert.deepEqual((await searchFileBytes(file([65, 90]), "ascii", "az")).matches, [{ offset: 0, length: 2 }]);
  assert.deepEqual(await searchFileBytes(file([0]), "hex", "aabb"), { matches: [], truncated: false, searchedBytes: 1 });
  assert.deepEqual(await searchFileBytes(file([]), "hex", "ff"), { matches: [], truncated: false, searchedBytes: 0 });
  assert.deepEqual(await searchFileBytes(file([1, 2, 3]), "hex", "ff", { maxScanBytes: 0 }),
    { matches: [], truncated: true, searchedBytes: 0 });
  assert.deepEqual(await searchFileBytes(file([1, 2, 3]), "hex", "ff", { maxScanBytes: 2 }),
    { matches: [], truncated: true, searchedBytes: 2 });
  let shortReads = 0;
  const tooShort = file([0]);
  const shortSlice = tooShort.slice;
  tooShort.slice = (start, end) => { shortReads++; return shortSlice(start, end); };
  await searchFileBytes(tooShort, "hex", "aabb");
  assert.equal(shortReads, 0);
  assert.equal(MAX_SEARCH_SCAN_BYTES, 268435456);
  assert.deepEqual(await searchFileBytes(file([1, 2, 3]), "hex", "ff"), { matches: [], truncated: false, searchedBytes: 3 });
  const capped = await searchFileBytes(file([1, 1, 1]), "hex", "01", { maxMatches: 2 });
  assert.deepEqual(capped, { matches: [{ offset: 0, length: 1 }, { offset: 1, length: 1 }], truncated: true, searchedBytes: 2 });
  const ranges = [];
  const bounded = file([1, 2, 3, 4]);
  const slice = bounded.slice;
  bounded.slice = (start, end) => { ranges.push([start, end]); return slice(start, end); };
  assert.deepEqual((await searchFileBytes(bounded, "hex", "010203", { chunkSize: 1 })).matches, [{ offset: 0, length: 3 }]);
  assert.deepEqual(ranges, [[0, 3], [1, 4]]);
  const scheduled = new AbortController();
  let reads = 0;
  const slow = file(Array(12).fill(0));
  const readSlice = slow.slice;
  slow.slice = (start, end) => { reads++; return readSlice(start, end); };
  const timer = globalThis.setTimeout;
  try {
    globalThis.setTimeout = (callback, ms) => timer(() => { scheduled.abort(); callback(); }, ms);
    await assert.rejects(searchFileBytes(slow, "hex", "ff", { chunkSize: 1, signal: scheduled.signal }), { name: "AbortError" });
    assert.equal(reads, 4);
  } finally { globalThis.setTimeout = timer; }
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(searchFileBytes(file([1]), "hex", "01", { signal: controller.signal }), { name: "AbortError" });
  const duringRead = new AbortController();
  const aborting = file([1], { slice: () => ({ arrayBuffer: async () => { duringRead.abort(); return new Uint8Array([1]).buffer; } }) });
  await assert.rejects(searchFileBytes(aborting, "hex", "01", { signal: duringRead.signal }), { name: "AbortError" });
});

test("file hashing validates size and cancellation and reports real progress", async () => {
  const empty = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
  const abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
  const progress = [];
  assert.equal(await hashFile(new Blob([]), { onProgress: p => progress.push(p) }), empty);
  assert.deepEqual(progress, [1]);
  assert.equal(await hashFile(new Blob(["abc"])), abc);
  assert.equal(await hashFile(new Blob([]), {}), empty);
  assert.equal(await hashFile(new Blob(["abc"]), {}), abc);
  let oversizeReads = 0;
  const huge = { size: MAX_BROWSER_FILE_SIZE + 1, arrayBuffer: async () => { oversizeReads++; return new ArrayBuffer(0); } };
  await assert.rejects(hashFile(huge), /1 GB/);
  assert.equal(oversizeReads, 0);
  assert.equal(MAX_BROWSER_FILE_SIZE, 1073741824);
  assert.equal(await hashFile({ size: MAX_BROWSER_FILE_SIZE, arrayBuffer: async () => new TextEncoder().encode("abc").buffer }), abc);
  for (const size of [3, 2097152]) {
    const shortProgress = [];
    await hashFile({ size, arrayBuffer: async () => new TextEncoder().encode("abc").buffer }, { onProgress: p => shortProgress.push(p) });
    assert.deepEqual(shortProgress, [1]);
  }
  const events = [];
  assert.equal(await hashFile({ size: 2097153, arrayBuffer: async () => new TextEncoder().encode("abc").buffer }, { onProgress: p => events.push(p) }), abc);
  assert.deepEqual(events, [0, 0.5, 1]);
  const before = new AbortController(); before.abort();
  await assert.rejects(hashFile(new Blob([]), { signal: before.signal }), { name: "AbortError" });
  const middle = new AbortController();
  await assert.rejects(hashFile({ size: 4194305, arrayBuffer: () => assert.fail("cancel before reading") },
    { signal: middle.signal, onProgress: () => middle.abort() }), { name: "AbortError" });
  const after = new AbortController();
  await assert.rejects(hashFile({ size: 1, arrayBuffer: async () => { after.abort(); return new ArrayBuffer(1); } },
    { signal: after.signal }), { name: "AbortError" });
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  try {
    Object.defineProperty(globalThis, "crypto", { configurable: true, value: undefined });
    await assert.rejects(computeBufferHash(new Uint8Array([1])), /Web Crypto/);
    assert.equal(await hashFile(new Blob([])), empty);
  } finally { Object.defineProperty(globalThis, "crypto", descriptor); }
});
