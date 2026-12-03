/**
 * Public entry point for the File Signature Analyzer forensic utility.
 */

export { FileSignatureAnalyzerPage } from "./components/FileSignatureAnalyzerPage";
export type { FileSignatureAnalyzerPageProps } from "./components/FileSignatureAnalyzerPage";
export * from "./types/signature.types";
export {
  FILE_SIGNATURES,
  MAX_HEADER_READ_BYTES,
  MAX_TAIL_READ_BYTES,
  MAX_INSPECTABLE_FILE_BYTES,
  ZIP_CONTAINER_EXTENSIONS,
  OLE2_CONTAINER_EXTENSIONS,
  ISOBMFF_CONTAINER_EXTENSIONS,
  FORMAT_LIMITATIONS,
} from "./constants/file-signatures";
export {
  analyzeFileSignature,
  buildHexViewerNavigationRequest,
  validateInspectableFile,
  formatFileSize,
} from "./services/signature-detection.service";
export { parseFileExtension, sanitizeFileName, matchesTypicalExtension } from "./utils/extension-matcher";
export { normalizeMimeType, compareBrowserMime } from "./utils/mime-matcher";
