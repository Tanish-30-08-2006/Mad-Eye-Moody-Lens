/**
 * Filename and extension inspection utilities.
 * Filenames are treated strictly as untrusted display and comparison metadata.
 */

export interface ParsedExtensionInfo {
  sanitizedFileName: string;
  extension: string;
  hasDoubleExtension: boolean;
  doubleExtensionNotice: string | null;
}

/**
 * Strips path components and control characters from an untrusted filename.
 */
export function sanitizeFileName(rawName: string): string {
  const raw = typeof rawName === "string" ? rawName : "";
  const baseName = raw.split(/[\\/]/).pop() ?? "";
  // Remove ASCII control chars (0x00-0x1F, 0x7F) to prevent UI/log spoofing
  const cleaned = [...baseName]
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join("")
    .trim();
  return cleaned || "unnamed-file";
}

/**
 * Extracts normalized lowercase extension (without leading dot) and checks for double extensions.
 */
export function parseFileExtension(rawName: string): ParsedExtensionInfo {
  const sanitizedFileName = sanitizeFileName(rawName);
  const parts = sanitizedFileName.split(".");

  // Dotfiles like ".gitignore" or filenames without dots have no extension
  if (parts.length <= 1 || (parts.length === 2 && parts[0] === "")) {
    return {
      sanitizedFileName,
      extension: "",
      hasDoubleExtension: false,
      doubleExtensionNotice: null,
    };
  }

  const last = parts[parts.length - 1]?.trim().toLowerCase() ?? "";
  const extension = /^[a-z0-9]{1,16}$/.test(last) ? last : "";

  const prev = parts.length >= 3 ? (parts[parts.length - 2]?.trim().toLowerCase() ?? "") : "";
  const commonExtensions = new Set([
    "jpg", "jpeg", "png", "gif", "webp", "bmp", "tif", "tiff", "ico", "avif",
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv", "json", "xml",
    "zip", "rar", "7z", "gz", "tar", "mp3", "wav", "flac", "ogg", "m4a",
    "mp4", "mov", "avi", "mkv", "webm", "mpg", "mpeg", "exe", "dll", "elf", "bin",
  ]);
  const hasDoubleExtension = Boolean(extension && prev && commonExtensions.has(prev) && prev !== extension);

  return {
    sanitizedFileName,
    extension,
    hasDoubleExtension,
    doubleExtensionNotice: hasDoubleExtension
      ? `Filename contains nested extensions (.${prev}.${extension}). Only the final extension (.${extension}) determines OS association.`
      : null,
  };
}

/**
 * Checks whether a normalized filename extension matches the detected format's typical extensions.
 */
export function matchesTypicalExtension(extension: string, typicalExtensions: readonly string[]): boolean {
  if (!extension) return false;
  const normalized = extension.toLowerCase();
  return typicalExtensions.some((ext) => ext.toLowerCase() === normalized);
}
