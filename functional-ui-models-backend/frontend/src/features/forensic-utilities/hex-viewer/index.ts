/**
 * Public entry point for the Hexadecimal File Viewer forensic utility.
 */

export { HexViewerPage } from "./components/HexViewerPage";
export type { HexViewerPageProps } from "./components/HexViewerPage";
export * from "./types/hex-viewer.types";
export {
  readHexWindow,
  readSelectionSlice,
  validateHexFile,
  extractHexFileMetadata,
  MAX_HEX_FILE_BYTES,
  MAX_COPY_SELECTION_BYTES,
} from "./services/hex-reader.service";
export {
  searchFileBytes,
  parseHexSearchQuery,
  parseAsciiSearchQuery,
  SEARCH_CHUNK_BYTES,
  MAX_SEARCH_QUERY_BYTES,
  MAX_SEARCH_MATCHES,
  MAX_SEARCH_SCAN_BYTES,
} from "./services/hex-search.service";
export {
  formatByteHex,
  formatOffsetHex,
  formatBytesHex,
  formatFileSize,
  parseOffsetInput,
} from "./utils/hex-format";
export { isPrintableAscii, byteToAsciiChar, formatBytesAscii } from "./utils/ascii-format";
export {
  DEFAULT_BYTES_PER_ROW,
  DEFAULT_WINDOW_BYTES,
  MAX_WINDOW_BYTES,
  alignOffsetToRow,
  clampWindowOffset,
  computePageRange,
  getNextWindowOffset,
  getPrevWindowOffset,
  getLastWindowOffset,
  normalizeSelectionRange,
  rangeContainsOffset,
} from "./utils/byte-range";
