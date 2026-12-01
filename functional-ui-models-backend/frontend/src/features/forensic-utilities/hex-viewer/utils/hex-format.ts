/**
 * Hexadecimal byte, offset, and file-size formatting utilities.
 */

import type { OffsetRadix } from "../types/hex-viewer.types.ts";

export function formatByteHex(byte: number): string {
  return (byte & 0xff).toString(16).toUpperCase().padStart(2, "0");
}

export function formatOffsetHex(offset: number, minDigits = 8): string {
  const safe = Number.isFinite(offset) && offset >= 0 ? Math.floor(offset) : 0;
  return safe.toString(16).toUpperCase().padStart(minDigits, "0");
}

export function formatBytesHex(bytes: Uint8Array, separator = " "): string {
  if (!bytes || bytes.length === 0) return "";
  const parts: string[] = new Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    parts[i] = formatByteHex(bytes[i]);
  }
  return parts.join(separator);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Parses a hex (e.g. "0x1A0" or "1A0") or decimal offset string and validates
 * it against [0, fileSize - 1].
 */
export function parseOffsetInput(
  rawInput: string,
  radix: OffsetRadix,
  fileSize: number
): { valid: true; offset: number } | { valid: false; error: string } {
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return { valid: false, error: "File is empty (0 bytes); no byte offset is valid." };
  }

  const trimmed = String(rawInput ?? "").trim();
  if (!trimmed) {
    return { valid: false, error: "Enter a byte offset." };
  }

  let effectiveRadix = radix;
  let digits = trimmed;

  if (/^0x/i.test(trimmed)) {
    effectiveRadix = "hex";
    digits = trimmed.slice(2);
  }

  if (effectiveRadix === "hex") {
    if (!/^[0-9a-f]+$/i.test(digits)) {
      return { valid: false, error: "Hexadecimal offset must contain digits 0–9 and A–F only." };
    }
    const parsed = Number.parseInt(digits, 16);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed >= fileSize) {
      return {
        valid: false,
        error: `Offset 0x${digits.toUpperCase()} is outside the file range (0x0 – 0x${formatOffsetHex(fileSize - 1, 1)}).`,
      };
    }
    return { valid: true, offset: parsed };
  }

  if (!/^\d+$/.test(digits)) {
    return { valid: false, error: "Decimal offset must contain digits 0–9 only." };
  }
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed >= fileSize) {
    return {
      valid: false,
      error: `Offset ${digits} is outside the file range (0 – ${(fileSize - 1).toLocaleString()} bytes).`,
    };
  }
  return { valid: true, offset: parsed };
}
