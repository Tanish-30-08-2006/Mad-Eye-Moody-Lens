/**
 * Safe ASCII representation helpers for raw binary byte inspection.
 * Non-printable bytes are rendered strictly as '.' and never interpreted as markup.
 */

export function isPrintableAscii(byte: number): boolean {
  return byte >= 0x20 && byte <= 0x7e;
}

export function byteToAsciiChar(byte: number): string {
  const b = byte & 0xff;
  return isPrintableAscii(b) ? String.fromCharCode(b) : ".";
}

export function formatBytesAscii(bytes: Uint8Array): string {
  if (!bytes || bytes.length === 0) return "";
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += byteToAsciiChar(bytes[i]);
  }
  return out;
}
