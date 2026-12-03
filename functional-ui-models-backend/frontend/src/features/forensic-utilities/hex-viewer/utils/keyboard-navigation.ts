/**
 * Keyboard navigation target calculation and DOM focus synchronization helpers for the Hex Grid.
 */

import type { BytesPerRow } from "../types/hex-viewer.types.ts";

export function getHexArrowTargetOffset(
  key: string,
  currentOffset: number,
  bytesPerRow: BytesPerRow | number
): number | null {
  switch (key) {
    case "ArrowRight":
      return currentOffset + 1;
    case "ArrowLeft":
      return currentOffset - 1;
    case "ArrowDown":
      return currentOffset + bytesPerRow;
    case "ArrowUp":
      return currentOffset - bytesPerRow;
    default:
      return null;
  }
}

export interface HexKeyboardNavigationPlan {
  targetOffset: number;
  needsWindowLoad: boolean;
}

export function planHexKeyboardNavigation(
  targetOffset: number,
  fileSize: number,
  windowOffset: number,
  windowLength: number
): HexKeyboardNavigationPlan | null {
  if (fileSize <= 0 || targetOffset < 0 || targetOffset >= fileSize) {
    return null;
  }
  const needsWindowLoad =
    targetOffset < windowOffset || targetOffset >= windowOffset + windowLength;
  return {
    targetOffset,
    needsWindowLoad,
  };
}

export interface FocusableElementLike {
  focus?: () => void;
}

export interface QueryContainerLike {
  querySelector?: (selector: string) => FocusableElementLike | null;
}

export function focusHexByteCell(
  container: QueryContainerLike | null | undefined,
  offset: number
): boolean {
  if (!container || typeof container.querySelector !== "function") {
    return false;
  }
  const cell = container.querySelector(`button[data-hex-offset="${offset}"]`);
  if (cell && typeof cell.focus === "function") {
    cell.focus();
    return true;
  }
  return false;
}
