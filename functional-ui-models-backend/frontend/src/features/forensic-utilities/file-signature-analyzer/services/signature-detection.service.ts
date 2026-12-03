/**
 * Client-side binary file signature detection and 3-way forensic comparison service.
 *
 * Reads only bounded header/tail slices via File.slice() so large files never
 * require loading entire payloads into browser memory.
 */

import {
  FILE_SIGNATURES,
  FORMAT_LIMITATIONS,
  MAX_HEADER_READ_BYTES,
  MAX_INSPECTABLE_FILE_BYTES,
  MAX_TAIL_READ_BYTES,
  OLE2_CONTAINER_EXTENSIONS,
  ZIP_CONTAINER_EXTENSIONS,
} from "../constants/file-signatures.ts";
import type {
  ComparisonAlignment,
  EvidenceLevel,
  FileInputMetadata,
  FileSignatureAnalysisResult,
  FileSignatureDefinition,
  FormatCategory,
  HexViewerNavigationRequest,
  SignatureStatus,
  StructuralFinding,
  ThreeWayComparison,
} from "../types/signature.types.ts";
import { matchesTypicalExtension, parseFileExtension } from "../utils/extension-matcher.ts";
import { compareBrowserMime } from "../utils/mime-matcher.ts";
import {
  getFirstHeaderBytePreview,
  validateBmpStructure,
  validateEbmlDocType,
  validateElfStructure,
  validateFlacHeader,
  validateIcoHeader,
  validateIsoBmffStructure,
  validateJpegStructure,
  validateMp3FrameHeader,
  validateMpegTsStride,
  validateOggPage,
  validatePdfStructure,
  validatePeStructure,
  validatePngStructure,
  validateRiffStructure,
  validateTarChecksum,
  validateTiffStructure,
  validateZipContainer,
} from "../utils/signature-validator.ts";

export interface InspectableFileLike {
  name: string;
  size: number;
  type: string;
  slice(start?: number, end?: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

export interface AnalyzeSignatureOptions {
  maxFileSizeBytes?: number;
  maxHeaderBytes?: number;
}

interface InternalDetectionMatch {
  formatId: string | null;
  formatName: string;
  category: FormatCategory;
  commonMimeTypes: string[];
  typicalExtensions: string[];
  signatureHex: string;
  signatureOffset: number | null;
  signatureLength: number;
  evidenceLevel: EvidenceLevel;
  evidenceBasis: string;
  isContainerFormat: boolean;
  containerCandidates: string[];
  structuralFindings: StructuralFinding[];
  warnings: string[];
  truncatedHint?: string;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function validateInspectableFile(
  file: unknown,
  maxFileSizeBytes = MAX_INSPECTABLE_FILE_BYTES
): { valid: true; file: InspectableFileLike } | { valid: false; error: string } {
  if (!file || typeof file !== "object") {
    return { valid: false, error: "Invalid input: expected a browser File object." };
  }
  const candidate = file as Partial<InspectableFileLike>;
  if (
    typeof candidate.name !== "string" ||
    typeof candidate.size !== "number" ||
    !Number.isFinite(candidate.size) ||
    candidate.size < 0 ||
    typeof candidate.slice !== "function"
  ) {
    return {
      valid: false,
      error: "The supplied input does not implement the required File slice interface.",
    };
  }
  if (candidate.size > maxFileSizeBytes) {
    return {
      valid: false,
      error: `File size (${formatFileSize(candidate.size)}) exceeds the ${formatFileSize(maxFileSizeBytes)} inspection limit.`,
    };
  }
  return { valid: true, file: candidate as InspectableFileLike };
}

function bytesMatchAt(
  haystack: Uint8Array,
  offset: number,
  pattern: readonly number[],
  mask?: readonly number[]
): boolean {
  if (offset < 0 || offset + pattern.length > haystack.length) return false;
  for (let i = 0; i < pattern.length; i++) {
    const m = mask ? mask[i] : 0xff;
    if ((haystack[offset + i] & m) !== (pattern[i] & m)) {
      return false;
    }
  }
  return true;
}

function findBytesIndex(haystack: Uint8Array, needle: readonly number[], maxStartOffset: number): number {
  const limit = Math.min(maxStartOffset, haystack.length - needle.length);
  for (let i = 0; i <= limit; i++) {
    if (bytesMatchAt(haystack, i, needle)) return i;
  }
  return -1;
}

function matchSignatureDefinition(bytes: Uint8Array, def: FileSignatureDefinition): boolean {
  if (!bytesMatchAt(bytes, def.offset, def.signatureBytes, def.signatureMask)) return false;
  if (def.secondaryBytes && def.secondaryOffset !== undefined) {
    return bytesMatchAt(bytes, def.secondaryOffset, def.secondaryBytes);
  }
  return true;
}

function detectTruncatedMagicPrefix(bytes: Uint8Array, fileSize: number): string | null {
  if (fileSize === 0 || bytes.length === 0) return null;

  const prefixChecks: ReadonlyArray<{ label: string; minFull: number; bytes: readonly number[] }> = [
    { label: "PNG Image", minFull: 8, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
    { label: "JPEG Image", minFull: 3, bytes: [0xff, 0xd8, 0xff] },
    { label: "GIF Image", minFull: 6, bytes: [0x47, 0x49, 0x46, 0x38] },
    { label: "PDF Document", minFull: 5, bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] },
    { label: "ZIP Container", minFull: 4, bytes: [0x50, 0x4b, 0x03, 0x04] },
    { label: "7-Zip Archive", minFull: 6, bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c] },
    { label: "RAR Archive", minFull: 7, bytes: [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07] },
    { label: "OLE2 Container", minFull: 8, bytes: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] },
    { label: "RIFF Container", minFull: 12, bytes: [0x52, 0x49, 0x46, 0x46] },
    { label: "ELF Executable", minFull: 4, bytes: [0x7f, 0x45, 0x4c, 0x46] },
  ];

  for (const check of prefixChecks) {
    if (fileSize < check.minFull && bytes.length >= 2) {
      const compareLen = Math.min(bytes.length, check.bytes.length);
      let allMatch = true;
      for (let i = 0; i < compareLen; i++) {
        if (bytes[i] !== check.bytes[i]) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        return `File is truncated (${fileSize} bytes); header prefix matches the first ${compareLen} byte(s) of a ${check.label} signature.`;
      }
    }
  }

  // Truncated ISO BMFF box (e.g. box size + partial/full ftyp without 16-byte major brand/minor version)
  if (fileSize < 16 && bytes.length >= 8 && bytesMatchAt(bytes, 4, [0x66, 0x74, 0x79, 0x70])) {
    return `File is truncated (${fileSize} bytes); 'ftyp' marker found at offset 4, but the minimum 16-byte ISO BMFF box header is incomplete.`;
  }

  return null;
}

function classifyIsoBmff(
  header: Uint8Array,
  fileSize: number
): InternalDetectionMatch | null {
  // Check 'ftyp' specifically at byte offset 4 and validate box size constraints
  if (header.length < 16 || !bytesMatchAt(header, 4, [0x66, 0x74, 0x79, 0x70])) {
    return null;
  }

  const { findings, majorBrand, compatibleBrands, boxSize } = validateIsoBmffStructure(header, fileSize);
  // Reject implausible ftyp box sizes so random 'ftyp' ASCII bytes at offset 4 are not misclassified
  if (boxSize < 16 || boxSize > 4096 || !/^[\x20-\x7e]{4}$/.test(majorBrand)) {
    return null;
  }

  const warnings: string[] = [];
  if (boxSize > fileSize) {
    warnings.push(`ftyp box declares ${boxSize} bytes, which exceeds actual file size (${fileSize} bytes).`);
  }

  const allBrands = [majorBrand, ...compatibleBrands];

  if (majorBrand === "avif" || majorBrand === "avis" || (majorBrand === "mif1" && allBrands.some((b) => b === "avif" || b === "avis"))) {
    return {
      formatId: "avif",
      formatName: "AVIF Image (ISO BMFF)",
      category: "Image",
      commonMimeTypes: ["image/avif"],
      typicalExtensions: ["avif"],
      signatureHex: "66 74 79 70 (ftyp @ +4, brand avif/avis)",
      signatureOffset: 4,
      signatureLength: 4,
      evidenceLevel: "Non-Zero Offset Match",
      evidenceBasis: `ISO BMFF 'ftyp' box at offset 4 with AVIF brand ('${majorBrand}').`,
      isContainerFormat: true,
      containerCandidates: ["AVIF Image", "ISO Base Media File Format"],
      structuralFindings: findings,
      warnings,
    };
  }

  if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(majorBrand)) {
    return {
      formatId: "heif",
      formatName: "HEIF / HEIC Image Container (ISO BMFF)",
      category: "Image",
      commonMimeTypes: ["image/heic", "image/heif"],
      typicalExtensions: ["heic", "heif"],
      signatureHex: `66 74 79 70 (ftyp @ +4, brand ${majorBrand})`,
      signatureOffset: 4,
      signatureLength: 4,
      evidenceLevel: "Non-Zero Offset Match",
      evidenceBasis: `ISO BMFF 'ftyp' box at offset 4 with HEIF brand ('${majorBrand}').`,
      isContainerFormat: true,
      containerCandidates: ["HEIC Image", "HEIF Container"],
      structuralFindings: findings,
      warnings,
    };
  }

  if (majorBrand === "qt  ") {
    return {
      formatId: "mov",
      formatName: "QuickTime MOV Video (ISO BMFF)",
      category: "Video",
      commonMimeTypes: ["video/quicktime"],
      typicalExtensions: ["mov", "qt"],
      signatureHex: "66 74 79 70 (ftyp @ +4, brand qt  )",
      signatureOffset: 4,
      signatureLength: 4,
      evidenceLevel: "Non-Zero Offset Match",
      evidenceBasis: "ISO BMFF 'ftyp' box at offset 4 with QuickTime brand ('qt  ').",
      isContainerFormat: true,
      containerCandidates: ["QuickTime Movie (.mov)"],
      structuralFindings: findings,
      warnings,
    };
  }

  if (majorBrand === "M4A " || majorBrand === "M4B " || majorBrand === "M4P ") {
    return {
      formatId: "m4a",
      formatName: "M4A / MP4 Audio Container (ISO BMFF)",
      category: "Audio",
      commonMimeTypes: ["audio/mp4", "audio/x-m4a", "video/mp4"],
      typicalExtensions: ["m4a", "m4b", "mp4"],
      signatureHex: `66 74 79 70 (ftyp @ +4, brand ${majorBrand.trim()})`,
      signatureOffset: 4,
      signatureLength: 4,
      evidenceLevel: "Non-Zero Offset Match",
      evidenceBasis: `ISO BMFF 'ftyp' box at offset 4 with audio container brand ('${majorBrand}').`,
      isContainerFormat: true,
      containerCandidates: ["M4A Audio", "MP4 ISO BMFF Container"],
      structuralFindings: findings,
      warnings,
    };
  }

  return {
    formatId: "mp4",
    formatName: "MP4 / ISO Base Media Container",
    category: "Video",
    commonMimeTypes: ["video/mp4", "audio/mp4", "video/x-m4v"],
    typicalExtensions: ["mp4", "m4v", "m4a", "3gp"],
    signatureHex: `66 74 79 70 (ftyp @ +4, brand ${majorBrand.trim()})`,
    signatureOffset: 4,
    signatureLength: 4,
    evidenceLevel: "Non-Zero Offset Match",
    evidenceBasis: `ISO BMFF 'ftyp' box at offset 4 (box size ${boxSize} bytes, major brand '${majorBrand}').`,
    isContainerFormat: true,
    containerCandidates: ["MP4 Video", "M4A Audio", "M4V Video"],
    structuralFindings: findings,
    warnings,
  };
}

function inspectTextHeuristic(
  header: Uint8Array,
  fileSize: number
): InternalDetectionMatch | null {
  if (header.length === 0) return null;

  // Reject binary data containing NUL bytes
  for (let i = 0; i < header.length; i++) {
    if (header[i] === 0x00) return null;
  }

  // Strip optional UTF-8 BOM
  const start =
    header.length >= 3 && header[0] === 0xef && header[1] === 0xbb && header[2] === 0xbf ? 3 : 0;

  let decoded: string;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(header.subarray(start));
  } catch {
    return null;
  }

  const trimmed = decoded.trimStart();
  if (!trimmed) return null;

  // Conservative XML inspection
  if (trimmed.startsWith("<?xml") || /^<[A-Za-z_][\w:.-]*(\s|>|\/)/.test(trimmed)) {
    const isSvg = /<svg[\s>]/i.test(trimmed.slice(0, 512));
    return {
      formatId: isSvg ? "svg" : "xml",
      formatName: isSvg ? "SVG Vector Image (XML Heuristic)" : "XML Document (Content Heuristic)",
      category: isSvg ? "Image" : "Structured Text",
      commonMimeTypes: isSvg ? ["image/svg+xml", "application/xml"] : ["application/xml", "text/xml"],
      typicalExtensions: isSvg ? ["svg", "xml"] : ["xml", "xhtml", "svg"],
      signatureHex: "Text Header (no fixed binary magic)",
      signatureOffset: start,
      signatureLength: Math.min(5, header.length - start),
      evidenceLevel: "Content Heuristic",
      evidenceBasis: trimmed.startsWith("<?xml")
        ? "UTF-8 text starts with an XML declaration ('<?xml')."
        : "UTF-8 text begins with an XML-style element tag without fixed binary magic.",
      isContainerFormat: false,
      containerCandidates: [],
      structuralFindings: [
        {
          check: "Text-Based Heuristic",
          severity: "info",
          detail: "XML/SVG has no fixed binary magic bytes; identification is based on valid UTF-8 header markup.",
        },
      ],
      warnings: [
        "XML and SVG formats do not use fixed binary signatures and can embed scripts or external entity declarations.",
      ],
    };
  }

  // Conservative JSON inspection
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const fullFileInSlice = fileSize <= header.length;
    if (fullFileInSlice) {
      try {
        JSON.parse(decoded);
        return {
          formatId: "json",
          formatName: "JSON Data (Content Heuristic)",
          category: "Structured Text",
          commonMimeTypes: ["application/json", "application/geo+json"],
          typicalExtensions: ["json", "geojson", "map"],
          signatureHex: "Text Header (no fixed binary magic)",
          signatureOffset: start,
          signatureLength: 1,
          evidenceLevel: "Content Heuristic",
          evidenceBasis: "Valid UTF-8 text parsed cleanly via JSON.parse() without binary magic bytes.",
          isContainerFormat: false,
          containerCandidates: [],
          structuralFindings: [
            {
              check: "JSON Syntax Verification",
              severity: "pass",
              detail: "Complete file fits in inspection window and parsed successfully as valid JSON.",
            },
          ],
          warnings: [
            "JSON has no binary magic signature; plain-text structures starting with '{' or '[' require content parsing.",
          ],
        };
      } catch {
        return null;
      }
    }

    // For >64 KB files, require a conservative JSON object/array key-value structure in prefix
    const looksLikeJsonObject = /^\{\s*"[^"\r\n]+"\s*:/.test(trimmed);
    const looksLikeJsonArray = /^\[\s*(\{|\[|"|-?\d|true|false|null)/.test(trimmed);
    if (looksLikeJsonObject || looksLikeJsonArray) {
      return {
        formatId: "json",
        formatName: "JSON Data (Prefix Heuristic)",
        category: "Structured Text",
        commonMimeTypes: ["application/json", "application/geo+json"],
        typicalExtensions: ["json", "geojson"],
        signatureHex: "Text Prefix (no fixed binary magic)",
        signatureOffset: start,
        signatureLength: 1,
        evidenceLevel: "Content Heuristic",
        evidenceBasis: "Valid UTF-8 header prefix matches structured JSON syntax; file exceeds 64 KB so full JSON parsing was skipped.",
        isContainerFormat: false,
        containerCandidates: [],
        structuralFindings: [
          {
            check: "JSON Prefix Check",
            severity: "info",
            detail: "Validated JSON syntax structure in the 64 KB header only to avoid loading the entire file.",
          },
        ],
        warnings: [
          "JSON syntax beyond the first 64 KB was not parsed.",
        ],
      };
    }
  }

  return null;
}

function detectBinaryFormat(
  header: Uint8Array,
  tail: Uint8Array | null,
  fileSize: number
): InternalDetectionMatch | null {
  // 1. Offset-0 exact signatures from registry
  const offsetZeroDefs = FILE_SIGNATURES.filter((d) => d.offset === 0);
  for (const def of offsetZeroDefs) {
    if (!matchSignatureDefinition(header, def)) continue;

    let findings: StructuralFinding[] = [];
    const warnings: string[] = [];
    let formatName = def.formatName;
    let formatId = def.id;
    let commonMimeTypes = [...def.commonMimeTypes];
    let typicalExtensions = [...def.typicalExtensions];
    let category = def.category;
    let isContainerFormat = Boolean(def.isContainerFormat);
    let containerCandidates: string[] = [];

    if (def.id === "png") {
      findings = validatePngStructure(header, fileSize);
    } else if (def.id === "jpeg") {
      findings = validateJpegStructure(header, tail, fileSize);
    } else if (def.id === "pdf") {
      findings = validatePdfStructure(header, tail, 0);
    } else if (def.id === "webp") {
      findings = validateRiffStructure(header, fileSize, "WEBP");
    } else if (def.id === "wav") {
      findings = validateRiffStructure(header, fileSize, "WAVE");
    } else if (def.id === "avi") {
      findings = validateRiffStructure(header, fileSize, "AVI ");
    } else if (def.id === "bmp") {
      findings = validateBmpStructure(header, fileSize);
    } else if (def.id === "tiff-le" || def.id === "tiff-be") {
      findings = validateTiffStructure(header, fileSize, def.id === "tiff-be");
    } else if (def.id === "ico") {
      findings = validateIcoHeader(header, fileSize);
    } else if (def.id === "flac") {
      findings = validateFlacHeader(header);
    } else if (def.id === "ogg") {
      findings = validateOggPage(header);
    } else if (def.id === "elf") {
      findings = validateElfStructure(header);
    } else if (def.id === "zip") {
      const zipCheck = validateZipContainer(header, fileSize);
      findings = zipCheck.findings;
      containerCandidates = zipCheck.subtypeHints.length
        ? zipCheck.subtypeHints
        : ["ZIP Archive", "DOCX / XLSX / PPTX (OOXML)", "ODT / EPUB / JAR / APK"];
      if (def.containerNote) warnings.push(def.containerNote);
    } else if (def.id === "ole2") {
      containerCandidates = ["DOC / XLS / PPT (Legacy Office)", "MSI Installer", "MSG Outlook Item"];
      if (def.containerNote) warnings.push(def.containerNote);
    } else if (def.id === "pe-mz") {
      const peCheck = validatePeStructure(header, fileSize);
      findings = peCheck.findings;
      if (!peCheck.hasPeHeader) {
        formatName = "DOS / MZ Executable";
        warnings.push("Verified MZ stub, but PE\\0\\0 signature was not observed within the inspected header.");
      }
    } else if (def.id === "ebml") {
      const ebml = validateEbmlDocType(header);
      findings = ebml.findings;
      if (ebml.docType === "webm") {
        formatId = "webm";
        formatName = "WebM Video (EBML)";
        commonMimeTypes = ["video/webm", "audio/webm"];
        typicalExtensions = ["webm"];
        isContainerFormat = false;
      } else if (ebml.docType === "matroska") {
        formatId = "mkv";
        formatName = "Matroska Video (MKV / EBML)";
        commonMimeTypes = ["video/x-matroska", "audio/x-matroska"];
        typicalExtensions = ["mkv", "mka"];
        isContainerFormat = false;
      } else {
        containerCandidates = ["WebM", "Matroska (MKV / MKA)"];
      }
    }

    return {
      formatId,
      formatName,
      category,
      commonMimeTypes,
      typicalExtensions,
      signatureHex: def.signatureHexLabel,
      signatureOffset: def.offset,
      signatureLength: def.signatureBytes.length,
      evidenceLevel: isContainerFormat ? "Container Signature Match" : "Strong Magic-Byte Match",
      evidenceBasis: `${def.description} Matched at byte offset ${def.offset}.`,
      isContainerFormat,
      containerCandidates,
      structuralFindings: findings,
      warnings,
    };
  }

  // 2. Generic RIFF container with unrecognized subtype at offset 8
  if (header.length >= 12 && bytesMatchAt(header, 0, [0x52, 0x49, 0x46, 0x46])) {
    const form = Array.from(header.subarray(8, 12))
      .map((b) => (b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : "."))
      .join("");
    return {
      formatId: "riff-other",
      formatName: `RIFF Container (${form})`,
      category: "Container",
      commonMimeTypes: ["application/octet-stream"],
      typicalExtensions: ["riff", "rmi", "cdr"],
      signatureHex: "52 49 46 46 (RIFF)",
      signatureOffset: 0,
      signatureLength: 4,
      evidenceLevel: "Container Signature Match",
      evidenceBasis: `RIFF header at offset 0 with form identifier '${form}' at offset 8.`,
      isContainerFormat: true,
      containerCandidates: [`RIFF (${form})`],
      structuralFindings: [
        {
          check: "RIFF Form Identifier",
          severity: "info",
          detail: `RIFF container carries form '${form}' at offset 8 rather than WEBP, WAVE, or AVI.`,
        },
      ],
      warnings: [],
    };
  }

  // 3. ISO Base Media File Format (`ftyp` at byte offset 4)
  const isoMatch = classifyIsoBmff(header, fileSize);
  if (isoMatch) return isoMatch;

  // 4. Frame-synced MP3 or MPEG-TS
  if (validateMp3FrameHeader(header)) {
    return {
      formatId: "mp3-sync",
      formatName: "MP3 Audio (Raw MPEG Frame Sync)",
      category: "Audio",
      commonMimeTypes: ["audio/mpeg", "audio/mp3"],
      typicalExtensions: ["mp3"],
      signatureHex: `${header[0].toString(16).toUpperCase().padStart(2, "0")} ${header[1].toString(16).toUpperCase().padStart(2, "0")} (MPEG Sync)`,
      signatureOffset: 0,
      signatureLength: 4,
      evidenceLevel: "Strong Magic-Byte Match",
      evidenceBasis: "Validated MPEG Audio Layer III frame sync header at offset 0 (no ID3v2 tag).",
      isContainerFormat: false,
      containerCandidates: [],
      structuralFindings: [
        {
          check: "MPEG Audio Frame Sync",
          severity: "pass",
          detail: "Offset 0 contains a valid MPEG Layer III frame header with valid bitrate and sample-rate indices.",
        },
      ],
      warnings: ["Raw MPEG frame sync is weaker than an ID3v2 header; random binary streams occasionally match sync bits."],
    };
  }

  if (validateMpegTsStride(header)) {
    return {
      formatId: "mpeg-ts",
      formatName: "MPEG Transport Stream (TS)",
      category: "Video",
      commonMimeTypes: ["video/mp2t"],
      typicalExtensions: ["ts", "mts", "m2ts"],
      signatureHex: "47 ... (188-byte stride sync)",
      signatureOffset: 0,
      signatureLength: 1,
      evidenceLevel: "Strong Magic-Byte Match",
      evidenceBasis: "Verified 0x47 sync bytes across three consecutive 188-byte MPEG-TS packets (offsets 0, 188, 376).",
      isContainerFormat: false,
      containerCandidates: [],
      structuralFindings: [
        {
          check: "MPEG-TS Packet Stride",
          severity: "pass",
          detail: "Confirmed 188-byte transport packet alignment across 3 consecutive packets.",
        },
      ],
      warnings: [],
    };
  }

  // 5. Non-zero offset registry signatures (TAR @ 257, DICOM @ 128, ISO9660 @ 32769)
  const nonZeroDefs = FILE_SIGNATURES.filter((d) => d.offset > 0);
  for (const def of nonZeroDefs) {
    if (!matchSignatureDefinition(header, def)) continue;
    const findings = def.id === "tar" ? validateTarChecksum(header) : [];
    return {
      formatId: def.id,
      formatName: def.formatName,
      category: def.category,
      commonMimeTypes: [...def.commonMimeTypes],
      typicalExtensions: [...def.typicalExtensions],
      signatureHex: def.signatureHexLabel,
      signatureOffset: def.offset,
      signatureLength: def.signatureBytes.length,
      evidenceLevel: "Non-Zero Offset Match",
      evidenceBasis: `${def.description} Matched at byte offset ${def.offset}.`,
      isContainerFormat: Boolean(def.isContainerFormat),
      containerCandidates: [],
      structuralFindings: findings,
      warnings: [],
    };
  }

  // 6. PDF located at non-zero offset within first 1024 bytes
  const pdfOffset = findBytesIndex(header, [0x25, 0x50, 0x44, 0x46, 0x2d], 1024);
  if (pdfOffset > 0) {
    return {
      formatId: "pdf",
      formatName: "PDF Document (Non-Zero Offset)",
      category: "Document",
      commonMimeTypes: ["application/pdf"],
      typicalExtensions: ["pdf"],
      signatureHex: `25 50 44 46 2D (%PDF- @ +${pdfOffset})`,
      signatureOffset: pdfOffset,
      signatureLength: 5,
      evidenceLevel: "Non-Zero Offset Match",
      evidenceBasis: `PDF '%PDF-' header located at byte offset ${pdfOffset} after leading preamble bytes.`,
      isContainerFormat: false,
      containerCandidates: [],
      structuralFindings: validatePdfStructure(header, tail, pdfOffset),
      warnings: [`%PDF- header did not start at byte 0 (found at offset ${pdfOffset}).`],
    };
  }

  // 7. Conservative JSON / XML content heuristics
  return inspectTextHeuristic(header, fileSize);
}

function evaluateThreeWayComparison(
  fileInfo: FileInputMetadata,
  detected: InternalDetectionMatch | null,
  statusIfMissing: "INSUFFICIENT DATA" | "UNKNOWN FORMAT",
  truncatedHint: string | null
): { status: SignatureStatus; comparison: ThreeWayComparison; warnings: string[] } {
  const warnings = [...(detected?.warnings ?? [])];
  if (fileInfo.doubleExtensionNotice) {
    warnings.push(fileInfo.doubleExtensionNotice);
  }

  if (!detected) {
    const extDetail = fileInfo.extension
      ? `Filename ends with '.${fileInfo.extension}', which cannot be verified against any known binary signature.`
      : "Filename has no extension.";
    const mimeDetail = fileInfo.browserMimeType
      ? `Browser reported '${fileInfo.browserMimeType}', which is unverified because no binary format was identified.`
      : "Browser did not report a MIME type.";

    if (statusIfMissing === "INSUFFICIENT DATA") {
      return {
        status: "INSUFFICIENT DATA",
        warnings,
        comparison: {
          extensionStatus: fileInfo.extension ? "Unverified" : "Not Reported",
          extensionDetail: extDetail,
          mimeStatus: fileInfo.browserMimeType ? "Unverified" : "Not Reported",
          mimeDetail,
          signatureSummary: truncatedHint ?? "Insufficient bytes to identify a complete binary signature.",
          explanation:
            truncatedHint ??
            "The file is empty or too short to contain a complete magic-byte header.",
        },
      };
    }

    return {
      status: "UNKNOWN FORMAT",
      warnings,
      comparison: {
        extensionStatus: fileInfo.extension ? "Unverified" : "Not Reported",
        extensionDetail: extDetail,
        mimeStatus: fileInfo.browserMimeType ? "Unverified" : "Not Reported",
        mimeDetail,
        signatureSummary: "No known binary signature or structured text format matched.",
        explanation:
          "Inspected header bytes do not match any signature in the analyzer registry. Unknown formats may be plain text, proprietary binary data, encrypted blobs, or unsupported formats.",
      },
    };
  }

  const extMatches = matchesTypicalExtension(fileInfo.extension, detected.typicalExtensions);
  const mimeCmp = compareBrowserMime(fileInfo.browserMimeType, detected.commonMimeTypes);

  const isZipBasedExtension =
    detected.formatId === "zip" && ZIP_CONTAINER_EXTENSIONS.has(fileInfo.extension);
  const isOleBasedExtension =
    detected.formatId === "ole2" && OLE2_CONTAINER_EXTENSIONS.has(fileInfo.extension);

  // Determine extension alignment
  let extensionStatus: ComparisonAlignment;
  let extensionDetail: string;
  if (!fileInfo.extension) {
    extensionStatus = "Not Reported";
    extensionDetail = `Filename has no extension; binary header identifies ${detected.formatName}.`;
  } else if (
    (isZipBasedExtension && fileInfo.extension !== "zip") ||
    (isOleBasedExtension && fileInfo.extension !== "ole")
  ) {
    extensionStatus = "Compatible Container";
    extensionDetail = `'.${fileInfo.extension}' is built on the ${detected.formatName} format, though full inner archive verification is not performed.`;
  } else if (extMatches) {
    extensionStatus = "Match";
    extensionDetail = `'.${fileInfo.extension}' matches typical extensions for ${detected.formatName}.`;
  } else {
    extensionStatus = "Mismatch";
    extensionDetail = `'.${fileInfo.extension}' conflicts with detected format ${detected.formatName} (expected: ${detected.typicalExtensions
      .map((e) => `.${e}`)
      .join(", ")}).`;
  }

  // Determine MIME alignment
  let mimeStatus: ComparisonAlignment;
  let mimeDetail: string;
  if (!mimeCmp.isReported) {
    mimeStatus = "Not Reported";
    mimeDetail = "Browser did not supply a MIME type (common for uncommon extensions or dragged streams).";
  } else if (mimeCmp.isGeneric && detected.formatId !== "riff-other") {
    mimeStatus = "Generic";
    mimeDetail = `Browser reported generic fallback MIME '${mimeCmp.normalizedBrowserMime}'.`;
  } else if (mimeCmp.matchesDetected) {
    mimeStatus = "Match";
    mimeDetail = `Browser MIME '${mimeCmp.normalizedBrowserMime}' is consistent with ${detected.formatName}.`;
  } else {
    mimeStatus = "Mismatch";
    mimeDetail = `Browser MIME '${mimeCmp.normalizedBrowserMime}' conflicts with detected format ${detected.formatName} (expected: ${detected.commonMimeTypes.join(", ")}).`;
  }

  // Overall status resolution
  let status: SignatureStatus;
  let explanation: string;

  if (extensionStatus === "Mismatch") {
    status = "EXTENSION MISMATCH";
    explanation =
      mimeStatus === "Mismatch"
        ? `Both the filename extension (.${fileInfo.extension}) and browser-reported MIME type (${mimeCmp.normalizedBrowserMime}) conflict with the detected binary signature (${detected.formatName}). A renamed extension or mislabeled media type can explain this discrepancy.`
        : `The filename extension (.${fileInfo.extension}) conflicts with the detected binary signature (${detected.formatName}). Filename extensions are user-controlled strings and do not reflect actual binary format.`;
  } else if (mimeStatus === "Mismatch") {
    status = "MIME MISMATCH";
    explanation = `The browser-reported MIME type (${mimeCmp.normalizedBrowserMime}) conflicts with the detected binary signature (${detected.formatName}), even though the filename extension does not directly contradict it.`;
  } else if (detected.isContainerFormat) {
    // ZIP/OLE2/EBML-ambiguous/OGG/ISOBMFF: keep conservative container status when non-primary container subtypes or shared containers apply
    const exactPrimaryContainer =
      (detected.formatId === "zip" && fileInfo.extension === "zip") ||
      (detected.formatId === "mp4" && fileInfo.extension === "mp4") ||
      (detected.formatId === "mov" && (fileInfo.extension === "mov" || fileInfo.extension === "qt")) ||
      (detected.formatId === "avif" && fileInfo.extension === "avif");

    if (exactPrimaryContainer) {
      status = "MATCH";
      explanation = `Filename extension (.${fileInfo.extension})${
        mimeStatus === "Match" ? " and browser MIME type" : ""
      } align with the detected ${detected.formatName} header. Because this is a container format, inner contents are not exhaustively verified.`;
    } else {
      status = "POSSIBLE CONTAINER FORMAT";
      explanation = `Detected ${detected.formatName}. ${
        fileInfo.extension
          ? `Extension '.${fileInfo.extension}' is compatible with this container family`
          : "No filename extension was present"
      }, but matching the outer container header alone does not guarantee the specific inner document or codec structure.`;
    }
  } else {
    status = "MATCH";
    explanation = fileInfo.extension
      ? `The detected binary signature (${detected.formatName}) aligns with the filename extension (.${fileInfo.extension})${
          mimeStatus === "Match" ? ` and browser MIME type (${mimeCmp.normalizedBrowserMime})` : ""
        }.`
      : `Binary header cleanly identifies ${detected.formatName}. No filename extension was present to compare.`;
  }

  return {
    status,
    warnings,
    comparison: {
      extensionStatus,
      extensionDetail,
      mimeStatus,
      mimeDetail,
      signatureSummary: `${detected.formatName} (${detected.signatureHex})`,
      explanation,
    },
  };
}

/**
 * Inspects a File's binary header locally via bounded File.slice() reads.
 */
export async function analyzeFileSignature(
  rawFile: InspectableFileLike,
  options: AnalyzeSignatureOptions = {}
): Promise<FileSignatureAnalysisResult> {
  const maxFileSize = options.maxFileSizeBytes ?? MAX_INSPECTABLE_FILE_BYTES;
  const maxHeaderBytes = Math.min(options.maxHeaderBytes ?? MAX_HEADER_READ_BYTES, MAX_HEADER_READ_BYTES);

  const validation = validateInspectableFile(rawFile, maxFileSize);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const file = validation.file;

  const extInfo = parseFileExtension(file.name);
  const fileInfo: FileInputMetadata = {
    fileName: file.name,
    sanitizedFileName: extInfo.sanitizedFileName,
    fileSize: file.size,
    formattedSize: formatFileSize(file.size),
    extension: extInfo.extension,
    hasDoubleExtension: extInfo.hasDoubleExtension,
    doubleExtensionNotice: extInfo.doubleExtensionNotice,
    browserMimeType: file.type || "",
    normalizedBrowserMime: compareBrowserMime(file.type || "", []).normalizedBrowserMime,
  };

  if (file.size === 0) {
    const { status, comparison, warnings } = evaluateThreeWayComparison(
      fileInfo,
      null,
      "INSUFFICIENT DATA",
      "File contains 0 bytes."
    );
    return {
      fileInfo,
      status,
      detectedFormat: "Insufficient Data (Empty File)",
      detectedFormatId: null,
      category: "Unknown",
      commonMimeTypes: [],
      typicalExtensions: [],
      signatureHex: "None (0 bytes)",
      observedHeaderHex: "",
      signatureOffset: null,
      signatureLength: 0,
      evidenceLevel: "Insufficient Data",
      evidenceBasis: "File is 0 bytes long; no binary header exists to inspect.",
      isContainerFormat: false,
      containerCandidates: [],
      comparison,
      structuralFindings: [
        {
          check: "File Size",
          severity: "warning",
          detail: "Uploaded file is empty (0 bytes).",
        },
      ],
      warnings,
      limitations: [...FORMAT_LIMITATIONS],
      bytesInspected: 0,
      headerPreviewBytes: [],
    };
  }

  const headerReadLen = Math.min(file.size, maxHeaderBytes);
  const headerBuffer = await file.slice(0, headerReadLen).arrayBuffer();
  const headerBytes = new Uint8Array(headerBuffer);

  let tailBytes: Uint8Array | null = null;
  let bytesInspected = headerBytes.length;

  // Read only a small bounded tail slice for JPEG EOI / PDF %%EOF checks when needed
  if (file.size > headerBytes.length && (bytesMatchAt(headerBytes, 0, [0xff, 0xd8, 0xff]) || findBytesIndex(headerBytes, [0x25, 0x50, 0x44, 0x46, 0x2d], 1024) >= 0)) {
    const tailLen = Math.min(file.size, MAX_TAIL_READ_BYTES);
    const tailBuffer = await file.slice(file.size - tailLen, file.size).arrayBuffer();
    tailBytes = new Uint8Array(tailBuffer);
    bytesInspected += tailBytes.length;
  } else if (file.size <= headerBytes.length) {
    tailBytes = headerBytes;
  }

  const detected = detectBinaryFormat(headerBytes, tailBytes, file.size);
  const truncatedHint = !detected ? detectTruncatedMagicPrefix(headerBytes, file.size) : null;
  const missingStatus: "INSUFFICIENT DATA" | "UNKNOWN FORMAT" =
    truncatedHint || file.size < 4 ? "INSUFFICIENT DATA" : "UNKNOWN FORMAT";

  const { status, comparison, warnings } = evaluateThreeWayComparison(
    fileInfo,
    detected,
    missingStatus,
    truncatedHint
  );

  const observedHeaderHex = getFirstHeaderBytePreview(headerBytes, detected?.signatureOffset ?? 0, 16);
  const headerPreviewBytes = Array.from(headerBytes.subarray(0, Math.min(64, headerBytes.length)));

  if (!detected) {
    const structuralFindings: StructuralFinding[] = truncatedHint
      ? [
          {
            check: "Truncated Magic Prefix",
            severity: "warning",
            detail: truncatedHint,
          },
        ]
      : missingStatus === "INSUFFICIENT DATA"
      ? [
          {
            check: "Minimum Header Length",
            severity: "warning",
            detail: `File has only ${file.size} byte(s), which is too short for reliable binary signature matching.`,
          },
        ]
      : [];

    return {
      fileInfo,
      status,
      detectedFormat:
        status === "INSUFFICIENT DATA" ? "Insufficient Data / Truncated Header" : "Unknown Binary / Unrecognized Format",
      detectedFormatId: null,
      category: "Unknown",
      commonMimeTypes: [],
      typicalExtensions: [],
      signatureHex: "None matched",
      observedHeaderHex,
      signatureOffset: null,
      signatureLength: 0,
      evidenceLevel: status === "INSUFFICIENT DATA" ? "Insufficient Data" : "No Known Signature",
      evidenceBasis:
        truncatedHint ??
        (status === "INSUFFICIENT DATA"
          ? `Only ${headerBytes.length} byte(s) available.`
          : `Inspected ${bytesInspected} header byte(s) without matching a known registry signature.`),
      isContainerFormat: false,
      containerCandidates: [],
      comparison,
      structuralFindings,
      warnings,
      limitations: [...FORMAT_LIMITATIONS],
      bytesInspected,
      headerPreviewBytes,
    };
  }

  return {
    fileInfo,
    status,
    detectedFormat: detected.formatName,
    detectedFormatId: detected.formatId,
    category: detected.category,
    commonMimeTypes: detected.commonMimeTypes,
    typicalExtensions: detected.typicalExtensions,
    signatureHex: detected.signatureHex,
    observedHeaderHex,
    signatureOffset: detected.signatureOffset,
    signatureLength: detected.signatureLength,
    evidenceLevel: detected.evidenceLevel,
    evidenceBasis: detected.evidenceBasis,
    isContainerFormat: detected.isContainerFormat,
    containerCandidates: detected.containerCandidates,
    comparison,
    structuralFindings: detected.structuralFindings,
    warnings,
    limitations: [...FORMAT_LIMITATIONS],
    bytesInspected,
    headerPreviewBytes,
  };
}

/**
 * Builds the integration payload for opening the detected signature offset in a Hex Viewer.
 */
export function buildHexViewerNavigationRequest(
  file: File,
  result: FileSignatureAnalysisResult
): HexViewerNavigationRequest | null {
  if (!file || result.signatureOffset === null) return null;
  return {
    file,
    highlightOffset: result.signatureOffset,
    highlightLength: Math.max(1, result.signatureLength),
    detectedFormat: result.detectedFormat,
  };
}
