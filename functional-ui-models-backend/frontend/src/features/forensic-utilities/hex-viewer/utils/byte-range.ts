/**
 * Bounded window calculation, offset alignment, and byte-selection helpers.
 */

import type { BytesPerRow, HexByteRange, HexSelectionRange } from "../types/hex-viewer.types.ts";

export const DEFAULT_BYTES_PER_ROW: BytesPerRow = 16;
export const DEFAULT_WINDOW_BYTES = 4096; // 4 KB = 256 rows at 16 bytes/row
export const MAX_WINDOW_BYTES = 16384; // 16 KB hard cap per visible window

export function alignOffsetToRow(offset: number, bytesPerRow: number): number {
  if (!Number.isFinite(offset) || offset <= 0) return 0;
  const step = bytesPerRow > 0 ? bytesPerRow : DEFAULT_BYTES_PER_ROW;
  return Math.floor(offset / step) * step;
}

export function clampWindowOffset(
  offset: number,
  fileSize: number,
  windowSize: number,
  bytesPerRow: number = DEFAULT_BYTES_PER_ROW
): number {
  if (!Number.isFinite(fileSize) || fileSize <= 0) return 0;
  const clamped = Math.max(0, Math.min(Math.floor(offset), fileSize - 1));
  const aligned = alignOffsetToRow(clamped, bytesPerRow);
  // Keep aligned start within file bounds without slicing past EOF
  if (fileSize <= windowSize) return 0;
  const maxStart = alignOffsetToRow(fileSize - 1, bytesPerRow);
  return Math.min(aligned, maxStart);
}

export function computePageRange(
  windowStart: number,
  windowLength: number,
  fileSize: number
): HexByteRange {
  if (fileSize <= 0 || windowLength <= 0) {
    return { start: 0, end: 0 };
  }
  const start = Math.max(0, Math.min(windowStart, fileSize));
  const end = Math.min(fileSize, start + windowLength);
  return { start, end };
}

export function getNextWindowOffset(
  currentOffset: number,
  windowSize: number,
  fileSize: number
): number {
  if (fileSize <= 0) return 0;
  const next = currentOffset + windowSize;
  return next < fileSize ? next : currentOffset;
}

export function getPrevWindowOffset(
  currentOffset: number,
  windowSize: number
): number {
  if (currentOffset <= 0) return 0;
  return Math.max(0, currentOffset - windowSize);
}

export function getLastWindowOffset(
  fileSize: number,
  windowSize: number,
  bytesPerRow: number = DEFAULT_BYTES_PER_ROW
): number {
  if (fileSize <= windowSize) return 0;
  const rawStart = Math.max(0, fileSize - windowSize);
  return alignOffsetToRow(rawStart, bytesPerRow);
}

export function normalizeSelectionRange(
  anchorOffset: number,
  focusOffset: number,
  fileSize: number
): HexSelectionRange | null {
  if (
    !Number.isFinite(fileSize) ||
    fileSize <= 0 ||
    !Number.isFinite(anchorOffset) ||
    !Number.isFinite(focusOffset)
  ) {
    return null;
  }
  const maxIdx = fileSize - 1;
  const a = Math.max(0, Math.min(Math.floor(anchorOffset), maxIdx));
  const b = Math.max(0, Math.min(Math.floor(focusOffset), maxIdx));
  return {
    start: Math.min(a, b),
    end: Math.max(a, b),
  };
}

export function rangeContainsOffset(
  offset: number,
  rangeStart: number,
  rangeLength: number
): boolean {
  if (rangeLength <= 0) return false;
  return offset >= rangeStart && offset < rangeStart + rangeLength;
}
