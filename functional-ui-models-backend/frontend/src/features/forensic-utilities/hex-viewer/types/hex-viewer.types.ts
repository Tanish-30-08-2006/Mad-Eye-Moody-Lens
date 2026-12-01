/**
 * Type definitions for the Hexadecimal File Viewer forensic utility.
 */

export type BytesPerRow = 8 | 16 | 32;

export type OffsetRadix = "hex" | "decimal";

export type HexSearchMode = "hex" | "ascii";

export interface HexSignatureHighlight {
  offset: number;
  length: number;
  detectedFormat: string;
  signatureHex?: string;
  evidenceBasis?: string;
  status?: string;
}

export interface HexViewerLaunchContext {
  file: File;
  signatureHighlight: HexSignatureHighlight | null;
}

export interface HexFileMetadata {
  fileName: string;
  sanitizedFileName: string;
  fileSize: number;
  formattedSize: string;
  extension: string;
  browserMimeType: string;
}

export interface HexByteRange {
  start: number;
  /** Exclusive end offset. */
  end: number;
}

export interface HexWindowData {
  offset: number;
  length: number;
  bytes: Uint8Array;
}

export interface HexSelectionRange {
  /** Inclusive start byte offset. */
  start: number;
  /** Inclusive end byte offset. */
  end: number;
}

export interface HexSearchMatch {
  offset: number;
  length: number;
}

export interface HexSearchResult {
  matches: HexSearchMatch[];
  truncated: boolean;
  searchedBytes: number;
}
