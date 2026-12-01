/**
 * Browser-reported MIME type normalization and comparison helpers.
 * Browser MIME strings typically originate from the OS extension registry and are untrusted.
 */

const MIME_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/x-png": "image/png",
  "image/x-ms-bmp": "image/bmp",
  "image/vnd.microsoft.icon": "image/x-icon",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/x-flac": "audio/flac",
  "audio/mp3": "audio/mpeg",
  "audio/x-m4a": "audio/mp4",
  "video/avi": "video/x-msvideo",
  "video/msvideo": "video/x-msvideo",
  "application/x-zip-compressed": "application/zip",
  "application/x-rar-compressed": "application/vnd.rar",
  "application/x-gzip": "application/gzip",
  "text/xml": "application/xml",
  "application/x-dosexec": "application/x-msdownload",
};

export interface MimeComparisonResult {
  normalizedBrowserMime: string;
  isReported: boolean;
  isGeneric: boolean;
  matchesDetected: boolean;
}

export function normalizeMimeType(rawMime: string): string {
  if (typeof rawMime !== "string") return "";
  const base = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!base || !base.includes("/")) return "";
  return MIME_ALIASES[base] ?? base;
}

export function compareBrowserMime(
  rawBrowserMime: string,
  expectedMimeTypes: readonly string[]
): MimeComparisonResult {
  const normalizedBrowserMime = normalizeMimeType(rawBrowserMime);
  if (!normalizedBrowserMime) {
    return {
      normalizedBrowserMime: "",
      isReported: false,
      isGeneric: false,
      matchesDetected: false,
    };
  }

  const isGeneric =
    normalizedBrowserMime === "application/octet-stream" ||
    normalizedBrowserMime === "binary/octet-stream";

  const canonicalExpected = new Set(expectedMimeTypes.map((m) => normalizeMimeType(m)));
  const matchesDetected = canonicalExpected.has(normalizedBrowserMime);

  return {
    normalizedBrowserMime,
    isReported: true,
    isGeneric,
    matchesDetected,
  };
}
