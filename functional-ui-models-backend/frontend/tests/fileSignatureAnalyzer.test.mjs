import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeFileSignature,
  buildHexViewerNavigationRequest,
} from "../src/features/forensic-utilities/file-signature-analyzer/services/signature-detection.service.ts";
import {
  parseFileExtension,
  sanitizeFileName,
} from "../src/features/forensic-utilities/file-signature-analyzer/utils/extension-matcher.ts";
import { validateZipContainer } from "../src/features/forensic-utilities/file-signature-analyzer/utils/signature-validator.ts";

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

test("Detects valid JPEG signature with matching extension and MIME", async () => {
  const jpegBytes = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0x00, 0x00, 0xff, 0xd9,
  ]);
  const res = await analyzeFileSignature(makeMockFile("photo.jpg", jpegBytes, "image/jpeg"));
  assert.equal(res.status, "MATCH");
  assert.equal(res.detectedFormatId, "jpeg");
  assert.equal(res.signatureOffset, 0);
  assert.equal(res.signatureLength, 3);
  assert.equal(res.comparison.extensionStatus, "Match");
  assert.equal(res.comparison.mimeStatus, "Match");
  assert.ok(res.structuralFindings.some((f) => f.check.includes("EOI") && f.severity === "pass"));
});

test("Detects valid PNG signature and parses IHDR dimensions", async () => {
  // 8-byte signature + IHDR chunk (length 13, type IHDR, 640x480, bitDepth 8, colorType 2)
  const pngBytes = new Uint8Array(40);
  pngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  pngBytes.set([0x00, 0x00, 0x00, 0x0d], 8); // length = 13
  pngBytes.set([0x49, 0x48, 0x44, 0x52], 12); // "IHDR"
  pngBytes.set([0x00, 0x00, 0x02, 0x80], 16); // width = 640
  pngBytes.set([0x00, 0x00, 0x01, 0xe0], 20); // height = 480
  pngBytes[24] = 8;
  pngBytes[25] = 2;

  const res = await analyzeFileSignature(makeMockFile("capture.png", pngBytes, "image/png"));
  assert.equal(res.status, "MATCH");
  assert.equal(res.detectedFormatId, "png");
  assert.equal(res.signatureOffset, 0);
  assert.ok(res.structuralFindings.some((f) => f.detail.includes("640 x 480")));
});

test("Detects PDF at offset 0 and validates %%EOF marker", async () => {
  const pdf = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
  const res = await analyzeFileSignature(makeMockFile("report.pdf", pdf, "application/pdf"));
  assert.equal(res.status, "MATCH");
  assert.equal(res.detectedFormatId, "pdf");
  assert.equal(res.signatureOffset, 0);
  assert.ok(res.structuralFindings.some((f) => f.check === "PDF Trailer Marker" && f.severity === "pass"));
});

test("Detects standard ZIP archive with .zip extension as MATCH", async () => {
  const zipBytes = new Uint8Array(48);
  zipBytes.set([0x50, 0x4b, 0x03, 0x04], 0);
  zipBytes[26] = 9; // filename len = 9 ("notes.txt")
  zipBytes.set(new TextEncoder().encode("notes.txt"), 30);

  const res = await analyzeFileSignature(makeMockFile("archive.zip", zipBytes, "application/zip"));
  assert.equal(res.status, "MATCH");
  assert.equal(res.detectedFormatId, "zip");
  assert.equal(res.isContainerFormat, true);
});

test("Classifies ZIP signature with .docx extension conservatively as POSSIBLE CONTAINER FORMAT", async () => {
  const ooxmlZip = new Uint8Array(64);
  ooxmlZip.set([0x50, 0x4b, 0x03, 0x04], 0);
  const entry = "word/document.xml";
  ooxmlZip[26] = entry.length;
  ooxmlZip.set(new TextEncoder().encode(entry), 30);

  const res = await analyzeFileSignature(
    makeMockFile(
      "contract.docx",
      ooxmlZip,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
  );
  assert.equal(res.status, "POSSIBLE CONTAINER FORMAT");
  assert.equal(res.detectedFormatId, "zip");
  assert.equal(res.comparison.extensionStatus, "Compatible Container");
  assert.ok(res.containerCandidates.some((c) => c.includes("DOCX")));
});

test("Detects MP4 via structured ftyp box at offset 4 and rejects misleading mid-file 'ftyp'", async () => {
  const mp4Bytes = new Uint8Array(32);
  mp4Bytes.set([0x00, 0x00, 0x00, 0x18], 0); // boxSize = 24
  mp4Bytes.set(new TextEncoder().encode("ftypisom"), 4);
  mp4Bytes.set([0x00, 0x00, 0x02, 0x00], 12);
  mp4Bytes.set(new TextEncoder().encode("isomiso2"), 16);

  const mp4Res = await analyzeFileSignature(makeMockFile("clip.mp4", mp4Bytes, "video/mp4"));
  assert.equal(mp4Res.status, "MATCH");
  assert.equal(mp4Res.detectedFormatId, "mp4");
  assert.equal(mp4Res.signatureOffset, 4);

  // QuickTime MOV brand
  const movBytes = new Uint8Array(mp4Bytes);
  movBytes.set(new TextEncoder().encode("qt  "), 8);
  const movRes = await analyzeFileSignature(makeMockFile("clip.mov", movBytes, "video/quicktime"));
  assert.equal(movRes.status, "MATCH");
  assert.equal(movRes.detectedFormatId, "mov");

  // AVIF brand
  const avifBytes = new Uint8Array(mp4Bytes);
  avifBytes.set(new TextEncoder().encode("avif"), 8);
  const avifRes = await analyzeFileSignature(makeMockFile("photo.avif", avifBytes, "image/avif"));
  assert.equal(avifRes.status, "MATCH");
  assert.equal(avifRes.detectedFormatId, "avif");

  // File containing 'ftyp' at arbitrary offset 20 should NOT be misclassified as MP4
  const fakeFtyp = new TextEncoder().encode("RANDOM BINARY DATA WITH ftypisom INSIDE");
  const fakeRes = await analyzeFileSignature(makeMockFile("not_a_video.mp4", fakeFtyp, "video/mp4"));
  assert.equal(fakeRes.status, "UNKNOWN FORMAT");
  assert.equal(fakeRes.detectedFormatId, null);
});

test("Differentiates RIFF subtypes (WebP, WAV, AVI, and generic RIFF)", async () => {
  function makeRiff(subtype, chunkTag = "\x00\x00\x00\x00") {
    const b = new Uint8Array(24);
    b.set(new TextEncoder().encode("RIFF"), 0);
    b.set([16, 0, 0, 0], 4); // riffSize = 16 -> total 24
    b.set(new TextEncoder().encode(subtype), 8);
    b.set(new TextEncoder().encode(chunkTag), 12);
    return b;
  }

  const webpRes = await analyzeFileSignature(makeMockFile("img.webp", makeRiff("WEBP", "VP8 "), "image/webp"));
  assert.equal(webpRes.detectedFormatId, "webp");
  assert.equal(webpRes.status, "MATCH");

  const wavRes = await analyzeFileSignature(makeMockFile("sound.wav", makeRiff("WAVE", "fmt "), "audio/wav"));
  assert.equal(wavRes.detectedFormatId, "wav");
  assert.equal(wavRes.status, "MATCH");

  const aviRes = await analyzeFileSignature(makeMockFile("movie.avi", makeRiff("AVI "), "video/x-msvideo"));
  assert.equal(aviRes.detectedFormatId, "avi");
  assert.equal(aviRes.status, "MATCH");

  const genericRiffRes = await analyzeFileSignature(makeMockFile("file.riff", makeRiff("RMID"), ""));
  assert.equal(genericRiffRes.detectedFormatId, "riff-other");
  assert.equal(genericRiffRes.status, "POSSIBLE CONTAINER FORMAT");
});

test("Highlights extension mismatch when ZIP archive is disguised as invoice.jpg", async () => {
  const zipBytes = new Uint8Array(40);
  zipBytes.set([0x50, 0x4b, 0x03, 0x04], 0);
  const res = await analyzeFileSignature(makeMockFile("invoice.jpg", zipBytes, "image/jpeg"));
  assert.equal(res.status, "EXTENSION MISMATCH");
  assert.equal(res.detectedFormatId, "zip");
  assert.equal(res.comparison.extensionStatus, "Mismatch");
  assert.equal(res.comparison.mimeStatus, "Mismatch");
  assert.match(res.comparison.explanation, /conflict/i);
  assert.ok(!JSON.stringify(res).toLowerCase().includes("malware"));
});

test("Highlights MIME mismatch when extension matches binary signature but browser MIME conflicts", async () => {
  const pngBytes = new Uint8Array(40);
  pngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  pngBytes.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  pngBytes.set([0x00, 0x00, 0x00, 0x10, 0x00, 0x00, 0x00, 0x10, 8, 2], 16);

  const res = await analyzeFileSignature(makeMockFile("diagram.png", pngBytes, "image/jpeg"));
  assert.equal(res.status, "MIME MISMATCH");
  assert.equal(res.comparison.extensionStatus, "Match");
  assert.equal(res.comparison.mimeStatus, "Mismatch");
});

test("Handles unknown binary files cleanly", async () => {
  const randomBinary = new Uint8Array([0x13, 0x99, 0xa1, 0x00, 0x44, 0x77, 0x88, 0xfe, 0x01, 0x02]);
  const res = await analyzeFileSignature(makeMockFile("blob.dat", randomBinary, "application/octet-stream"));
  assert.equal(res.status, "UNKNOWN FORMAT");
  assert.equal(res.detectedFormatId, null);
  assert.equal(res.evidenceLevel, "No Known Signature");
});

test("Handles empty (0-byte) files as INSUFFICIENT DATA", async () => {
  const res = await analyzeFileSignature(makeMockFile("empty.png", new Uint8Array(0), "image/png"));
  assert.equal(res.status, "INSUFFICIENT DATA");
  assert.equal(res.bytesInspected, 0);
  assert.equal(res.evidenceLevel, "Insufficient Data");
});

test("Detects truncated headers (partial PNG and partial ftyp box) as INSUFFICIENT DATA", async () => {
  const partialPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const pngRes = await analyzeFileSignature(makeMockFile("truncated.png", partialPng, "image/png"));
  assert.equal(pngRes.status, "INSUFFICIENT DATA");
  assert.match(pngRes.evidenceBasis, /truncated/i);

  const partialMp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
  const mp4Res = await analyzeFileSignature(makeMockFile("truncated.mp4", partialMp4, "video/mp4"));
  assert.equal(mp4Res.status, "INSUFFICIENT DATA");
  assert.match(mp4Res.evidenceBasis, /ftyp/i);
});

test("Rejects malformed/non-File inputs and oversized files gracefully", async () => {
  await assert.rejects(() => analyzeFileSignature(null), /Invalid input/i);
  await assert.rejects(() => analyzeFileSignature({ name: "bad.bin" }), /File slice interface/i);
  await assert.rejects(
    () => analyzeFileSignature(makeMockFile("huge.bin", new Uint8Array(16), "", 5 * 1024 * 1024 * 1024)),
    /exceeds/i
  );
});

test("Detects non-zero offset signatures (POSIX TAR at +257, DICOM at +128, PDF with preamble)", async () => {
  // Valid 512-byte POSIX ustar header with checksum
  const tarBlock = new Uint8Array(512);
  tarBlock.set(new TextEncoder().encode("sample.txt"), 0);
  tarBlock.set(new TextEncoder().encode("0000644\0"), 100);
  tarBlock.set(new TextEncoder().encode("0000000\0"), 108);
  tarBlock.set(new TextEncoder().encode("0000000\0"), 116);
  tarBlock.set(new TextEncoder().encode("00000000000\0"), 124);
  tarBlock.set(new TextEncoder().encode("00000000000\0"), 136);
  tarBlock.fill(0x20, 148, 156); // checksum placeholder spaces
  tarBlock[156] = 0x30;
  tarBlock.set(new TextEncoder().encode("ustar"), 257);
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += tarBlock[i];
  const checksumStr = sum.toString(8).padStart(6, "0") + "\0 ";
  tarBlock.set(new TextEncoder().encode(checksumStr), 148);

  const tarRes = await analyzeFileSignature(makeMockFile("backup.tar", tarBlock, "application/x-tar"));
  assert.equal(tarRes.status, "MATCH");
  assert.equal(tarRes.detectedFormatId, "tar");
  assert.equal(tarRes.signatureOffset, 257);
  assert.ok(tarRes.structuralFindings.some((f) => f.check === "TAR Header Checksum" && f.severity === "pass"));

  // DICOM at +128
  const dicom = new Uint8Array(140);
  dicom.set(new TextEncoder().encode("DICM"), 128);
  const dicomRes = await analyzeFileSignature(makeMockFile("scan.dcm", dicom, "application/dicom"));
  assert.equal(dicomRes.status, "MATCH");
  assert.equal(dicomRes.detectedFormatId, "dicom");
  assert.equal(dicomRes.signatureOffset, 128);

  // PDF with 16-byte preamble
  const pdfWithPreamble = new Uint8Array(40);
  pdfWithPreamble.fill(0x20, 0, 16);
  pdfWithPreamble.set(new TextEncoder().encode("%PDF-1.5\n%%EOF"), 16);
  const pdfRes = await analyzeFileSignature(makeMockFile("preamble.pdf", pdfWithPreamble, "application/pdf"));
  assert.equal(pdfRes.status, "MATCH");
  assert.equal(pdfRes.signatureOffset, 16);
  assert.equal(pdfRes.evidenceLevel, "Non-Zero Offset Match");
});

test("Inspects large files via bounded File.slice() without reading full payload", async () => {
  const header = new Uint8Array(64);
  header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  header.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  header.set([0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0x03, 0x00, 8, 6], 16);

  const largeFile = makeMockFile("huge_image.png", header, "image/png", 500 * 1024 * 1024);
  const res = await analyzeFileSignature(largeFile);
  assert.equal(res.status, "MATCH");
  assert.equal(res.detectedFormatId, "png");
  assert.equal(largeFile._slices.length, 1);
  assert.equal(largeFile._slices[0].start, 0);
  assert.equal(largeFile._slices[0].end, 65536);
  assert.ok(res.bytesInspected <= 65536);
});

test("Distinguishes EBML WebM vs MKV and handles conservative JSON/XML and double extensions", async () => {
  const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d]);
  const webmRes = await analyzeFileSignature(makeMockFile("clip.webm", webm, "video/webm"));
  assert.equal(webmRes.detectedFormatId, "webm");
  assert.equal(webmRes.status, "MATCH");

  const jsonBytes = new TextEncoder().encode('{"hello": "world", "count": 2}');
  const jsonRes = await analyzeFileSignature(makeMockFile("config.json", jsonBytes, "application/json"));
  assert.equal(jsonRes.detectedFormatId, "json");
  assert.equal(jsonRes.evidenceLevel, "Content Heuristic");
  assert.equal(jsonRes.status, "MATCH");

  const extInfo = parseFileExtension("../../folder/report.pdf.exe");
  assert.equal(extInfo.extension, "exe");
  assert.equal(extInfo.hasDoubleExtension, true);
  assert.equal(sanitizeFileName("bad\x00name\x1b.txt"), "badname.txt");

  // Windows PE executable disguised as photo.jpg -> EXTENSION MISMATCH, non-null Hex Viewer payload
  const peBytes = new Uint8Array(132);
  peBytes[0] = 0x4d;
  peBytes[1] = 0x5a;
  peBytes[0x3c] = 0x80; // e_lfanew = 128
  peBytes.set([0x50, 0x45, 0x00, 0x00], 128);
  const peMock = makeMockFile("photo.pdf.jpg", peBytes, "image/jpeg");
  const peRes = await analyzeFileSignature(peMock);
  assert.equal(peRes.status, "EXTENSION MISMATCH");
  assert.equal(peRes.detectedFormatId, "pe-mz");
  assert.ok(peRes.warnings.some((w) => w.includes(".pdf.jpg")));

  const hexReq = buildHexViewerNavigationRequest(peMock, peRes);
  assert.deepEqual(hexReq, {
    file: peMock,
    highlightOffset: 0,
    highlightLength: 2,
    detectedFormat: "Windows PE / MZ Executable",
  });
});

function buildZipLfhEntry(name, payload = new Uint8Array(0), { flags = 0, method = 0, extraLen = 0 } = {}) {
  const nameBytes = new TextEncoder().encode(name);
  const total = 30 + nameBytes.length + extraLen + payload.length;
  const buf = new Uint8Array(total);
  const view = new DataView(buf.buffer);
  buf.set([0x50, 0x4b, 0x03, 0x04], 0);
  view.setUint16(6, flags, true);
  view.setUint16(8, method, true);
  view.setUint32(18, payload.length, true);
  view.setUint32(22, payload.length, true);
  view.setUint16(26, nameBytes.length, true);
  view.setUint16(28, extraLen, true);
  buf.set(nameBytes, 30);
  buf.set(payload, 30 + nameBytes.length + extraLen);
  return buf;
}

test("ZIP validation rejects truncated header, filename, and extra fields without passing structural check", () => {
  // 1. Shorter than 30-byte LFH
  const tiny = new Uint8Array(24);
  tiny.set([0x50, 0x4b, 0x03, 0x04], 0);
  const tinyRes = validateZipContainer(tiny, 24);
  assert.equal(tinyRes.subtypeHints.length, 0);
  assert.ok(tinyRes.findings.some((f) => f.check === "ZIP Local File Header" && f.severity === "warning"));
  assert.equal(tinyRes.findings.some((f) => f.severity === "pass"), false);

  // 2. Truncated filename (declares 25 bytes, total buffer only 40 bytes -> needs 55)
  const truncName = new Uint8Array(40);
  truncName.set([0x50, 0x4b, 0x03, 0x04], 0);
  new DataView(truncName.buffer).setUint16(26, 25, true);
  const truncNameRes = validateZipContainer(truncName, 40);
  assert.equal(truncNameRes.subtypeHints.length, 0);
  assert.ok(truncNameRes.findings.some((f) => f.check === "ZIP Local File Header" && f.severity === "warning"));
  assert.equal(truncNameRes.findings.some((f) => f.severity === "pass"), false);

  // 3. Truncated extra field (filename fits, but extraLen=32 exceeds available/fileSize)
  const truncExtra = new Uint8Array(48);
  truncExtra.set([0x50, 0x4b, 0x03, 0x04], 0);
  const extraView = new DataView(truncExtra.buffer);
  extraView.setUint16(26, 9, true); // "notes.txt" fits (30+9=39 <= 48)
  extraView.setUint16(28, 32, true); // total LFH = 71 > 48
  truncExtra.set(new TextEncoder().encode("notes.txt"), 30);
  const truncExtraRes = validateZipContainer(truncExtra, 48);
  assert.equal(truncExtraRes.subtypeHints.length, 0);
  assert.ok(truncExtraRes.findings.some((f) => f.check === "ZIP Local File Header" && f.severity === "warning"));
  assert.equal(truncExtraRes.findings.some((f) => f.severity === "pass"), false);
});

test("ZIP validation ignores arbitrary container-like strings inside body payload", async () => {
  // Ordinary ZIP entry "notes.txt" whose payload mentions OOXML/APK/EPUB paths
  const body = new TextEncoder().encode(
    "This plain note mentions word/document.xml xl/workbook.xml AndroidManifest.xml META-INF/MANIFEST.MF mimetypeapplication/epub+zip"
  );
  const ordinaryZip = buildZipLfhEntry("notes.txt", body);

  const zipCheck = validateZipContainer(ordinaryZip, ordinaryZip.length);
  assert.equal(zipCheck.subtypeHints.length, 0);
  assert.ok(zipCheck.findings.some((f) => f.check === "ZIP Local File Header" && f.severity === "pass"));
  assert.ok(zipCheck.findings.some((f) => f.check === "Container Subtype Scope"));

  // Disguised as .docx -> should NOT claim DOCX from body strings
  const res = await analyzeFileSignature(makeMockFile("fake.docx", ordinaryZip));
  assert.equal(res.detectedFormatId, "zip");
  assert.equal(res.containerCandidates.some((c) => c === "DOCX (OOXML Word)"), false);
});

test("ZIP validation identifies OOXML and EPUB subtypes from parsed sequential LFH entries", () => {
  // Multi-entry DOCX: [Content_Types].xml followed by word/document.xml
  const e1 = buildZipLfhEntry("[Content_Types].xml", new TextEncoder().encode("<Types/>"));
  const e2 = buildZipLfhEntry("word/document.xml", new TextEncoder().encode("<w:document/>"));
  const docxBytes = new Uint8Array(e1.length + e2.length);
  docxBytes.set(e1, 0);
  docxBytes.set(e2, e1.length);

  const docxCheck = validateZipContainer(docxBytes, docxBytes.length);
  assert.deepEqual(docxCheck.subtypeHints, ["DOCX (OOXML Word)"]);
  assert.ok(docxCheck.findings.some((f) => f.check === "Container Entry Identification"));

  // Multi-entry EPUB: uncompressed first entry "mimetype" with exact "application/epub+zip"
  const epubMime = buildZipLfhEntry("mimetype", new TextEncoder().encode("application/epub+zip"));
  const epubContainer = buildZipLfhEntry("META-INF/container.xml", new TextEncoder().encode("<container/>"));
  const epubBytes = new Uint8Array(epubMime.length + epubContainer.length);
  epubBytes.set(epubMime, 0);
  epubBytes.set(epubContainer, epubMime.length);

  const epubCheck = validateZipContainer(epubBytes, epubBytes.length);
  assert.deepEqual(epubCheck.subtypeHints, ["EPUB eBook"]);

  // Entry with bit-3 data descriptor flag stops traversal cleanly without scanning trailing payload
  const streamEntry = buildZipLfhEntry(
    "notes.txt",
    new TextEncoder().encode("PK\x03\x04word/document.xml"),
    { flags: 0x08 }
  );
  const streamCheck = validateZipContainer(streamEntry, streamEntry.length);
  assert.deepEqual(streamCheck.subtypeHints, []);
});
