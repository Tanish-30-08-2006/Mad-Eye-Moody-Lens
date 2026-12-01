/**
 * Type definitions for the File Signature Analyzer forensic utility.
 */

export type FormatCategory =
  | "Image"
  | "Document"
  | "Archive"
  | "Container"
  | "Audio"
  | "Video"
  | "Executable"
  | "Structured Text"
  | "Unknown";

export type SignatureStatus =
  | "MATCH"
  | "EXTENSION MISMATCH"
  | "MIME MISMATCH"
  | "UNKNOWN FORMAT"
  | "INSUFFICIENT DATA"
  | "POSSIBLE CONTAINER FORMAT";

export type EvidenceLevel =
  | "Strong Magic-Byte Match"
  | "Container Signature Match"
  | "Non-Zero Offset Match"
  | "Content Heuristic"
  | "Insufficient Data"
  | "No Known Signature";

export type ComparisonAlignment =
  | "Match"
  | "Mismatch"
  | "Compatible Container"
  | "Not Reported"
  | "Generic"
  | "Unverified";

export type StructuralSeverity = "pass" | "info" | "warning" | "error";

export interface StructuralFinding {
  check: string;
  severity: StructuralSeverity;
  detail: string;
}

export interface FileSignatureDefinition {
  id: string;
  formatName: string;
  category: FormatCategory;
  commonMimeTypes: readonly string[];
  typicalExtensions: readonly string[];
  offset: number;
  signatureBytes: readonly number[];
  /** Optional bitmask per signature byte (defaults to 0xFF when omitted). */
  signatureMask?: readonly number[];
  /** Optional secondary byte sequence checked at a fixed offset (e.g., RIFF subtype). */
  secondaryOffset?: number;
  secondaryBytes?: readonly number[];
  signatureHexLabel: string;
  isContainerFormat?: boolean;
  containerNote?: string;
  description: string;
}

export interface FileInputMetadata {
  fileName: string;
  sanitizedFileName: string;
  fileSize: number;
  formattedSize: string;
  extension: string;
  hasDoubleExtension: boolean;
  doubleExtensionNotice: string | null;
  browserMimeType: string;
  normalizedBrowserMime: string;
}

export interface ThreeWayComparison {
  extensionStatus: ComparisonAlignment;
  extensionDetail: string;
  mimeStatus: ComparisonAlignment;
  mimeDetail: string;
  signatureSummary: string;
  explanation: string;
}

export interface HexViewerNavigationRequest {
  file: File;
  highlightOffset: number;
  highlightLength: number;
  detectedFormat: string;
  signatureHex?: string;
  evidenceBasis?: string;
  status?: SignatureStatus;
}

export interface FileSignatureAnalysisResult {
  fileInfo: FileInputMetadata;
  status: SignatureStatus;
  detectedFormat: string;
  detectedFormatId: string | null;
  category: FormatCategory;
  commonMimeTypes: string[];
  typicalExtensions: string[];
  signatureHex: string;
  observedHeaderHex: string;
  signatureOffset: number | null;
  signatureLength: number;
  evidenceLevel: EvidenceLevel;
  evidenceBasis: string;
  isContainerFormat: boolean;
  containerCandidates: string[];
  comparison: ThreeWayComparison;
  structuralFindings: StructuralFinding[];
  warnings: string[];
  limitations: string[];
  bytesInspected: number;
  headerPreviewBytes: number[];
}
