/**
 * Bounded slice-based file reader for the Hexadecimal File Viewer.
 * Reads only the requested window via File.slice() so multi-gigabyte files
 * never enter browser memory in full.
 */

import type { HexFileMetadata, HexWindowData } from "../types/hex-viewer.types.ts";
import { parseFileExtension } from "../../file-signature-analyzer/utils/extension-matcher.ts";
import { MAX_WINDOW_BYTES, DEFAULT_WINDOW_BYTES } from "../utils/byte-range.ts";
import { formatFileSize } from "../utils/hex-format.ts";

export const MAX_HEX_FILE_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB safety ceiling
export const MAX_COPY_SELECTION_BYTES = 65536; // 64 KB cap for clipboard selection reads

export interface InspectableHexFile {
  name: string;
  size: number;
  type: string;
  slice(start?: number, end?: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

export function validateHexFile(
  file: unknown,
  maxBytes = MAX_HEX_FILE_BYTES
): { valid: true; file: InspectableHexFile } | { valid: false; error: string } {
  if (!file || typeof file !== "object") {
    return { valid: false, error: "Invalid input: expected a browser File object." };
  }
  const candidate = file as Partial<InspectableHexFile>;
  if (
    typeof candidate.name !== "string" ||
    typeof candidate.size !== "number" ||
    !Number.isFinite(candidate.size) ||
    candidate.size < 0 ||
    typeof candidate.slice !== "function"
  ) {
    return {
      valid: false,
      error: "The supplied object does not support File.slice() binary reads.",
    };
  }
  if (candidate.size > maxBytes) {
    return {
      valid: false,
      error: `File size (${formatFileSize(candidate.size)}) exceeds the ${formatFileSize(maxBytes)} hex inspection limit.`,
    };
  }
  return { valid: true, file: candidate as InspectableHexFile };
}

export function extractHexFileMetadata(file: InspectableHexFile): HexFileMetadata {
  const { sanitizedFileName, extension } = parseFileExtension(file.name);
  return {
    fileName: file.name,
    sanitizedFileName,
    fileSize: file.size,
    formattedSize: formatFileSize(file.size),
    extension,
    browserMimeType: file.type || "",
  };
}

/**
 * Reads a bounded [offset, offset + length) slice from the file.
 */
export async function readHexWindow(
  file: InspectableHexFile,
  offset: number,
  windowSize: number = DEFAULT_WINDOW_BYTES
): Promise<HexWindowData> {
  const validation = validateHexFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  if (!Number.isInteger(offset) || offset < 0) {
    throw new Error("Byte offset must be a non-negative integer.");
  }
  if (!Number.isInteger(windowSize) || windowSize <= 0 || windowSize > MAX_WINDOW_BYTES) {
    throw new Error(`Window size must be between 1 and ${MAX_WINDOW_BYTES} bytes.`);
  }

  if (file.size === 0) {
    if (offset !== 0) {
      throw new Error("Offset is out of bounds for an empty (0-byte) file.");
    }
    return { offset: 0, length: 0, bytes: new Uint8Array(0) };
  }

  if (offset >= file.size) {
    throw new Error(`Offset ${offset} exceeds file size (${file.size} bytes).`);
  }

  const end = Math.min(file.size, offset + windowSize);
  const buffer = await file.slice(offset, end).arrayBuffer();
  const bytes = new Uint8Array(buffer);
  return {
    offset,
    length: bytes.byteLength,
    bytes,
  };
}

/**
 * Reads a bounded selection slice for clipboard copy / inspection without exceeding memory caps.
 */
export async function readSelectionSlice(
  file: InspectableHexFile,
  startInclusive: number,
  endInclusive: number,
  maxBytes = MAX_COPY_SELECTION_BYTES
): Promise<Uint8Array> {
  const validation = validateHexFile(file);
  if (!validation.valid) throw new Error(validation.error);
  if (!Number.isInteger(startInclusive) || !Number.isInteger(endInclusive) || startInclusive < 0 || endInclusive < startInclusive) {
    throw new Error("Invalid byte selection range.");
  }
  if (file.size === 0 || startInclusive >= file.size) {
    throw new Error("Selection range falls outside the file.");
  }
  const clampedEndExclusive = Math.min(file.size, endInclusive + 1);
  const requestedLen = clampedEndExclusive - startInclusive;
  if (requestedLen > maxBytes) {
    throw new Error(`Selection size (${formatFileSize(requestedLen)}) exceeds the ${formatFileSize(maxBytes)} clipboard copy limit.`);
  }
  const buffer = await file.slice(startInclusive, clampedEndExclusive).arrayBuffer();
  return new Uint8Array(buffer);
}
