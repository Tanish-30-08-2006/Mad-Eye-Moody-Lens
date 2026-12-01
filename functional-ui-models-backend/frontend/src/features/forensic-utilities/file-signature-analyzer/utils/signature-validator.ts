/**
 * Lightweight structural validation helpers for detected formats.
 *
 * These checks verify basic header boundaries and container identifiers after
 * initial magic-byte matching. They do NOT constitute full format parsing or
 * certify that the file is free of corruption or embedded payloads.
 */

import type { StructuralFinding } from "../types/signature.types.ts";

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (start < 0 || start + length > bytes.length) return "";
  let out = "";
  for (let i = start; i < start + length; i++) {
    const b = bytes[i];
    out += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : ".";
  }
  return out;
}

function readUint32BE(bytes: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 4 > bytes.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4);
  return view.getUint32(0, false);
}

function readUint32LE(bytes: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 4 > bytes.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4);
  return view.getUint32(0, true);
}

function readUint16LE(bytes: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 2 > bytes.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 2);
  return view.getUint16(0, true);
}

export function validatePngStructure(header: Uint8Array, fileSize: number): StructuralFinding[] {
  const findings: StructuralFinding[] = [];
  if (fileSize < 33 || header.length < 25) {
    findings.push({
      check: "PNG IHDR Chunk",
      severity: "warning",
      detail: "File is truncated before a complete PNG IHDR header (minimum 33 bytes including IHDR + IEND).",
    });
    return findings;
  }

  const ihdrLen = readUint32BE(header, 8);
  const ihdrType = readAscii(header, 12, 4);
  if (ihdrType !== "IHDR" || ihdrLen !== 13) {
    findings.push({
      check: "PNG IHDR Chunk",
      severity: "error",
      detail: `Expected 13-byte IHDR chunk at offset 8; found '${ihdrType || "unknown"}' (length ${ihdrLen ?? "?"}).`,
    });
    return findings;
  }

  const width = readUint32BE(header, 16) ?? 0;
  const height = readUint32BE(header, 20) ?? 0;
  const bitDepth = header[24];
  const colorType = header[25];
  if (width === 0 || height === 0) {
    findings.push({
      check: "PNG Dimensions",
      severity: "error",
      detail: `Malformed IHDR reports invalid dimensions (${width} x ${height}).`,
    });
  } else {
    findings.push({
      check: "PNG IHDR Header",
      severity: "pass",
      detail: `Valid IHDR chunk at offset 8: ${width} x ${height} px, bit depth ${bitDepth}, color type ${colorType}.`,
    });
  }
  return findings;
}

export function validateJpegStructure(
  header: Uint8Array,
  tail: Uint8Array | null,
  fileSize: number
): StructuralFinding[] {
  const findings: StructuralFinding[] = [];
  if (header.length < 4 || fileSize < 4) {
    findings.push({
      check: "JPEG Marker Header",
      severity: "warning",
      detail: "Header is too short to inspect the first JPEG segment marker after FF D8.",
    });
    return findings;
  }

  const marker = header[3];
  const markerHex = `FF ${marker.toString(16).toUpperCase().padStart(2, "0")}`;
  const knownMarkers: Record<number, string> = {
    0xe0: "APP0 (JFIF)",
    0xe1: "APP1 (EXIF / XMP)",
    0xe2: "APP2 (ICC Profile)",
    0xdb: "DQT (Quantization Table)",
    0xc0: "SOF0 (Baseline DCT)",
    0xc2: "SOF2 (Progressive DCT)",
    0xee: "APP14 (Adobe)",
  };
  const label = knownMarkers[marker];
  findings.push({
    check: "JPEG Start Marker",
    severity: label ? "pass" : "info",
    detail: label
      ? `SOI (FF D8) immediately followed by ${markerHex} ${label}.`
      : `SOI (FF D8) followed by marker ${markerHex}.`,
  });

  if (tail && tail.length >= 2) {
    const endsWithEoi = tail[tail.length - 2] === 0xff && tail[tail.length - 1] === 0xd9;
    if (endsWithEoi) {
      findings.push({
        check: "JPEG End-of-Image (EOI)",
        severity: "pass",
        detail: "File ends cleanly with JPEG EOI marker (FF D9).",
      });
    } else {
      // Check if FF D9 exists earlier in the tail (suggesting appended trailing bytes)
      let eoiPos = -1;
      for (let i = tail.length - 3; i >= 0; i--) {
        if (tail[i] === 0xff && tail[i + 1] === 0xd9) {
          eoiPos = i;
          break;
        }
      }
      if (eoiPos >= 0) {
        const trailingBytes = tail.length - (eoiPos + 2);
        findings.push({
          check: "JPEG End-of-Image (EOI)",
          severity: "warning",
          detail: `EOI marker (FF D9) found ${trailingBytes} byte(s) before EOF; trailing data is present after the JPEG stream.`,
        });
      } else {
        findings.push({
          check: "JPEG End-of-Image (EOI)",
          severity: "warning",
          detail: "JPEG EOI marker (FF D9) was not found in the inspected tail bytes; file may be truncated or have appended data.",
        });
      }
    }
  }
  return findings;
}

export function validatePdfStructure(
  header: Uint8Array,
  tail: Uint8Array | null,
  signatureOffset: number
): StructuralFinding[] {
  const findings: StructuralFinding[] = [];
  const prefix = readAscii(header, signatureOffset, 12);
  const versionMatch = /^%PDF-(\d+\.\d+)/.exec(prefix);
  if (signatureOffset > 0) {
    findings.push({
      check: "PDF Header Offset",
      severity: "warning",
      detail: `%PDF- header appears at non-zero byte offset ${signatureOffset}; leading preamble bytes exist before the PDF header.`,
    });
  } else {
    findings.push({
      check: "PDF Header Placement",
      severity: "pass",
      detail: versionMatch
        ? `PDF ${versionMatch[1]} header begins cleanly at offset 0.`
        : "PDF header begins cleanly at offset 0.",
    });
  }

  if (tail && tail.length > 0) {
    const tailText = readAscii(tail, 0, tail.length);
    if (tailText.includes("%%EOF")) {
      findings.push({
        check: "PDF Trailer Marker",
        severity: "pass",
        detail: "%%EOF trailer marker observed near end of file.",
      });
    } else {
      findings.push({
        check: "PDF Trailer Marker",
        severity: "warning",
        detail: "%%EOF marker not found within the final inspected bytes; file may be truncated or carry trailing data.",
      });
    }
  }
  return findings;
}

export function validateRiffStructure(
  header: Uint8Array,
  fileSize: number,
  expectedSubtype: "WEBP" | "WAVE" | "AVI "
): StructuralFinding[] {
  const findings: StructuralFinding[] = [];
  if (header.length < 12) {
    findings.push({
      check: "RIFF Header",
      severity: "warning",
      detail: "Header is shorter than the 12-byte RIFF container header.",
    });
    return findings;
  }

  const riffSize = readUint32LE(header, 4);
  const formType = readAscii(header, 8, 4);
  if (formType !== expectedSubtype) {
    findings.push({
      check: "RIFF Form Identifier",
      severity: "error",
      detail: `Expected RIFF form '${expectedSubtype}' at offset 8; found '${formType}'.`,
    });
    return findings;
  }

  findings.push({
    check: "RIFF Form Identifier",
    severity: "pass",
    detail: `RIFF header at offset 0 declares '${formType.trim()}' subtype at offset 8.`,
  });

  if (riffSize !== null) {
    const declaredTotal = riffSize + 8;
    if (declaredTotal > fileSize) {
      findings.push({
        check: "RIFF Chunk Size",
        severity: "warning",
        detail: `Declared RIFF payload size (${declaredTotal} bytes) exceeds actual file size (${fileSize} bytes); file may be truncated.`,
      });
    } else if (expectedSubtype === "WEBP" && header.length >= 16) {
      const vp8Tag = readAscii(header, 12, 4);
      const validWebpChunks = new Set(["VP8 ", "VP8L", "VP8X"]);
      findings.push({
        check: "WebP Primary Chunk",
        severity: validWebpChunks.has(vp8Tag) ? "pass" : "info",
        detail: validWebpChunks.has(vp8Tag)
          ? `Found WebP bitstream chunk '${vp8Tag.trim()}' at offset 12.`
          : `First chunk at offset 12 is '${vp8Tag}'.`,
      });
    } else if (expectedSubtype === "WAVE" && header.length >= 16) {
      const firstSubchunk = readAscii(header, 12, 4);
      findings.push({
        check: "WAVE Subchunk",
        severity: firstSubchunk === "fmt " || firstSubchunk === "JUNK" || firstSubchunk === "bext" ? "pass" : "info",
        detail: `First WAVE subchunk after header is '${firstSubchunk}'.`,
      });
    }
  }
  return findings;
}

export function validateZipContainer(header: Uint8Array, fileSize: number): {
  findings: StructuralFinding[];
  subtypeHints: string[];
} {
  const findings: StructuralFinding[] = [];
  const subtypeHints: string[] = [];

  if (header.length < 30 || fileSize < 22) {
    findings.push({
      check: "ZIP Local File Header",
      severity: "warning",
      detail: "File is shorter than a minimum ZIP record.",
    });
    return { findings, subtypeHints };
  }

  const fileNameLen = readUint16LE(header, 26) ?? 0;
  const extraLen = readUint16LE(header, 28) ?? 0;
  const firstEntryName =
    fileNameLen > 0 && 30 + fileNameLen <= header.length
      ? readAscii(header, 30, Math.min(fileNameLen, 120))
      : "";

  findings.push({
    check: "ZIP Local File Header",
    severity: "pass",
    detail: firstEntryName
      ? `First ZIP entry header declares filename '${firstEntryName}' (extra field ${extraLen} bytes).`
      : `Valid PK\\x03\\x04 Local File Header structure at offset 0.`,
  });

  // Scan the bounded header slice for well-known container member paths without parsing full ZIP central directory
  const asciiSlice = readAscii(header, 0, Math.min(header.length, 4096));
  if (asciiSlice.includes("word/")) subtypeHints.push("DOCX (OOXML Word)");
  if (asciiSlice.includes("xl/")) subtypeHints.push("XLSX (OOXML Excel)");
  if (asciiSlice.includes("ppt/")) subtypeHints.push("PPTX (OOXML PowerPoint)");
  if (asciiSlice.includes("[Content_Types].xml") && subtypeHints.length === 0) {
    subtypeHints.push("OOXML Container");
  }
  if (asciiSlice.includes("META-INF/MANIFEST.MF")) subtypeHints.push("JAR / Java Archive");
  if (asciiSlice.includes("AndroidManifest.xml") || asciiSlice.includes("classes.dex")) {
    subtypeHints.push("APK (Android Package)");
  }
  if (asciiSlice.includes("mimetypeapplication/epub+zip")) subtypeHints.push("EPUB eBook");
  if (asciiSlice.includes("mimetypeapplication/vnd.oasis.opendocument")) subtypeHints.push("OpenDocument (ODF)");

  if (subtypeHints.length > 0) {
    findings.push({
      check: "Container Entry Hint",
      severity: "info",
      detail: `Header entries suggest container subtype: ${subtypeHints.join(", ")}. Full central directory verification is not performed.`,
    });
  } else {
    findings.push({
      check: "Container Subtype Scope",
      severity: "info",
      detail: "ZIP signature alone does not distinguish standard ZIP archives from OOXML/ODF/JAR/APK containers without full directory inspection.",
    });
  }

  return { findings, subtypeHints };
}

export function validateIsoBmffStructure(
  header: Uint8Array,
  fileSize: number
): {
  findings: StructuralFinding[];
  majorBrand: string;
  compatibleBrands: string[];
  boxSize: number;
} {
  const findings: StructuralFinding[] = [];
  if (header.length < 16) {
    return { findings, majorBrand: "", compatibleBrands: [], boxSize: 0 };
  }

  const boxSize = readUint32BE(header, 0) ?? 0;
  const majorBrand = readAscii(header, 8, 4);
  const minorVersion = readUint32BE(header, 12) ?? 0;
  const compatibleBrands: string[] = [];

  const brandLimit = Math.min(boxSize, header.length, 256);
  for (let off = 16; off + 4 <= brandLimit; off += 4) {
    compatibleBrands.push(readAscii(header, off, 4));
  }

  if (boxSize < 16 || boxSize > fileSize) {
    findings.push({
      check: "ISOBMFF ftyp Box Boundary",
      severity: "warning",
      detail: `Declared ftyp box size (${boxSize} bytes) is inconsistent with inspected file size (${fileSize} bytes).`,
    });
  } else {
    findings.push({
      check: "ISOBMFF ftyp Box",
      severity: "pass",
      detail: `ftyp box at offset 4 has size ${boxSize} bytes, major brand '${majorBrand}', minor version ${minorVersion}${
        compatibleBrands.length ? `, compatible brands [${compatibleBrands.join(", ")}]` : ""
      }.`,
    });
  }

  return { findings, majorBrand, compatibleBrands, boxSize };
}

export function validateBmpStructure(header: Uint8Array, fileSize: number): StructuralFinding[] {
  const findings: StructuralFinding[] = [];
  if (header.length < 18) {
    findings.push({
      check: "BMP Header",
      severity: "warning",
      detail: "Header too short (< 18 bytes) to validate DIB header size.",
    });
    return findings;
  }
  const declaredSize = readUint32LE(header, 2) ?? 0;
  const dibSize = readUint32LE(header, 14) ?? 0;
  const validDibSizes = new Set([12, 40, 52, 56, 64, 108, 124]);
  findings.push({
    check: "BMP DIB Header",
    severity: validDibSizes.has(dibSize) ? "pass" : "warning",
    detail: validDibSizes.has(dibSize)
      ? `Valid DIB header size (${dibSize} bytes); declared BMP file size ${declaredSize} bytes (actual ${fileSize} bytes).`
      : `Unexpected DIB header size (${dibSize} bytes) after BM marker; may not be a standard BMP image.`,
  });
  return findings;
}

export function validateTiffStructure(header: Uint8Array, fileSize: number, bigEndian: boolean): StructuralFinding[] {
  const findings: StructuralFinding[] = [];
  if (header.length < 8) return findings;
  const ifdOffset = bigEndian ? readUint32BE(header, 4) : readUint32LE(header, 4);
  if (ifdOffset === null || ifdOffset < 8 || ifdOffset >= fileSize) {
    findings.push({
      check: "TIFF IFD0 Offset",
      severity: "warning",
      detail: `IFD0 offset (${ifdOffset ?? "?"}) falls outside valid TIFF file boundaries (file size ${fileSize} bytes).`,
    });
  } else {
    findings.push({
      check: "TIFF IFD0 Offset",
      severity: "pass",
      detail: `First Image File Directory (IFD0) points to valid byte offset ${ifdOffset}.`,
    });
  }
  return findings;
}

export function validatePeStructure(header: Uint8Array, fileSize: number): {
  findings: StructuralFinding[];
  hasPeHeader: boolean;
} {
  const findings: StructuralFinding[] = [];
  if (header.length < 64) {
    findings.push({
      check: "DOS MZ Stub",
      severity: "warning",
      detail: "Header shorter than 64 bytes; cannot read e_lfanew pointer to verify PE header.",
    });
    return { findings, hasPeHeader: false };
  }

  const lfanew = readUint32LE(header, 0x3c) ?? 0;
  if (lfanew >= 64 && lfanew + 4 <= header.length && readAscii(header, lfanew, 4) === "PE..") {
    // Verify exact bytes 50 45 00 00 (readAscii turns 00 into '.')
    const exactPe =
      header[lfanew] === 0x50 &&
      header[lfanew + 1] === 0x45 &&
      header[lfanew + 2] === 0x00 &&
      header[lfanew + 3] === 0x00;
    if (exactPe) {
      findings.push({
        check: "PE Header Signature",
        severity: "pass",
        detail: `DOS e_lfanew at 0x3C points to valid PE\\0\\0 header at offset ${lfanew} (0x${lfanew.toString(16).toUpperCase()}).`,
      });
      return { findings, hasPeHeader: true };
    }
  }

  findings.push({
    check: "PE Header Pointer",
    severity: "info",
    detail: `MZ header present; e_lfanew (${lfanew}) does not resolve to PE\\0\\0 within the inspected ${Math.min(header.length, fileSize)} header bytes (may be a 16-bit DOS MZ binary or non-standard offset).`,
  });
  return { findings, hasPeHeader: false };
}

export function validateElfStructure(header: Uint8Array): StructuralFinding[] {
  const findings: StructuralFinding[] = [];
  if (header.length < 7) return findings;
  const eiClass = header[4] === 1 ? "32-bit" : header[4] === 2 ? "64-bit" : `unknown class (${header[4]})`;
  const eiData = header[5] === 1 ? "little-endian" : header[5] === 2 ? "big-endian" : `unknown endianness (${header[5]})`;
  const eiVersion = header[6];
  findings.push({
    check: "ELF Identification Header",
    severity: (header[4] === 1 || header[4] === 2) && (header[5] === 1 || header[5] === 2) && eiVersion === 1 ? "pass" : "warning",
    detail: `ELF class: ${eiClass}, byte order: ${eiData}, ELF version: ${eiVersion}.`,
  });
  return findings;
}

export function validateTarChecksum(header: Uint8Array): StructuralFinding[] {
  if (header.length < 512) {
    return [
      {
        check: "TAR Header Block",
        severity: "warning",
        detail: "Header is shorter than a full 512-byte POSIX TAR header block.",
      },
    ];
  }

  const octalField = readAscii(header, 148, 8).replace(/[\s.\0]+/g, "");
  const expectedChecksum = Number.parseInt(octalField, 8);
  if (!Number.isFinite(expectedChecksum)) {
    return [
      {
        check: "TAR Header Checksum",
        severity: "warning",
        detail: "TAR ustar signature present at offset 257, but header checksum field is not valid octal.",
      },
    ];
  }

  let sum = 0;
  for (let i = 0; i < 512; i++) {
    sum += i >= 148 && i < 156 ? 0x20 : header[i];
  }

  return [
    {
      check: "TAR Header Checksum",
      severity: sum === expectedChecksum ? "pass" : "warning",
      detail:
        sum === expectedChecksum
          ? `512-byte TAR block checksum verified (${expectedChecksum}).`
          : `TAR block checksum mismatch (header reports ${expectedChecksum}, computed ${sum}).`,
    },
  ];
}

export function validateEbmlDocType(header: Uint8Array): {
  findings: StructuralFinding[];
  docType: "webm" | "matroska" | null;
} {
  const findings: StructuralFinding[] = [];
  const limit = Math.min(header.length, 256);
  // Look for EBML DocType element ID (0x42 0x82) followed by VINT length and ASCII DocType
  for (let i = 4; i + 4 < limit; i++) {
    if (header[i] === 0x42 && header[i + 1] === 0x82) {
      const lenByte = header[i + 2];
      const len = lenByte & 0x7f;
      if (len >= 3 && len <= 16 && i + 3 + len <= limit) {
        const docType = readAscii(header, i + 3, len).toLowerCase();
        if (docType === "webm") {
          findings.push({
            check: "EBML DocType",
            severity: "pass",
            detail: "EBML DocType element identifies 'webm' container.",
          });
          return { findings, docType: "webm" };
        }
        if (docType === "matroska") {
          findings.push({
            check: "EBML DocType",
            severity: "pass",
            detail: "EBML DocType element identifies 'matroska' (MKV) container.",
          });
          return { findings, docType: "matroska" };
        }
      }
    }
  }
  findings.push({
    check: "EBML DocType",
    severity: "info",
    detail: "EBML header detected, but DocType ('webm' vs 'matroska') was not resolved in the inspected prefix.",
  });
  return { findings, docType: null };
}

export function validateOggPage(header: Uint8Array): StructuralFinding[] {
  const findings: StructuralFinding[] = [];
  if (header.length < 28) return findings;
  const version = header[4];
  findings.push({
    check: "Ogg Page Version",
    severity: version === 0 ? "pass" : "warning",
    detail: version === 0 ? "Ogg stream structure version 0 confirmed." : `Unexpected Ogg version byte ${version}.`,
  });

  if (header.length >= 36) {
    const segCount = header[26];
    const payloadOffset = 27 + segCount;
    if (payloadOffset + 8 <= header.length) {
      const codecSig = readAscii(header, payloadOffset, 8);
      if (codecSig.includes("OpusHead")) {
        findings.push({ check: "Ogg Codec Header", severity: "info", detail: "Ogg payload carries OpusHead audio stream." });
      } else if (codecSig.includes("vorbis")) {
        findings.push({ check: "Ogg Codec Header", severity: "info", detail: "Ogg payload carries Vorbis audio stream." });
      } else if (codecSig.includes("theora")) {
        findings.push({ check: "Ogg Codec Header", severity: "info", detail: "Ogg payload carries Theora video stream." });
      }
    }
  }
  return findings;
}

export function validateFlacHeader(header: Uint8Array): StructuralFinding[] {
  if (header.length < 8) return [];
  const blockType = header[4] & 0x7f;
  return [
    {
      check: "FLAC STREAMINFO Block",
      severity: blockType === 0 ? "pass" : "warning",
      detail:
        blockType === 0
          ? "Mandatory STREAMINFO metadata block found immediately after fLaC signature."
          : `Expected STREAMINFO block type 0 at offset 4; found type ${blockType}.`,
    },
  ];
}

export function validateIcoHeader(header: Uint8Array, fileSize: number): StructuralFinding[] {
  if (header.length < 6) return [];
  const count = readUint16LE(header, 4) ?? 0;
  const minRequired = 6 + count * 16;
  return [
    {
      check: "ICO Directory Count",
      severity: count >= 1 && fileSize >= minRequired ? "pass" : "warning",
      detail:
        count >= 1
          ? `Declares ${count} icon image entry/entries (directory table fits within ${fileSize} bytes: ${fileSize >= minRequired ? "yes" : "no"}).`
          : "ICO header declares 0 images.",
    },
  ];
}

export function validateMp3FrameHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  if (bytes[0] !== 0xff || (bytes[1] & 0xe0) !== 0xe0) return false;
  const versionBits = (bytes[1] >> 3) & 0x03; // 01 is reserved
  const layerBits = (bytes[1] >> 1) & 0x03; // 00 is reserved, 01 is Layer III
  const bitrateIdx = (bytes[2] >> 4) & 0x0f; // 15 is bad
  const sampleRateIdx = (bytes[2] >> 2) & 0x03; // 3 is reserved
  return versionBits !== 1 && layerBits === 1 && bitrateIdx !== 0 && bitrateIdx !== 15 && sampleRateIdx !== 3;
}

export function validateMpegTsStride(bytes: Uint8Array): boolean {
  // Require at least 3 consecutive 188-byte MPEG-TS packets starting with 0x47
  return bytes.length >= 377 && bytes[0] === 0x47 && bytes[188] === 0x47 && bytes[376] === 0x47;
}

export function getFirstHeaderBytePreview(bytes: Uint8Array, offset = 0, length = 16): string {
  const end = Math.min(bytes.length, offset + length);
  const parts: string[] = [];
  for (let i = offset; i < end; i++) {
    parts.push(bytes[i].toString(16).toUpperCase().padStart(2, "0"));
  }
  return parts.join(" ");
}
