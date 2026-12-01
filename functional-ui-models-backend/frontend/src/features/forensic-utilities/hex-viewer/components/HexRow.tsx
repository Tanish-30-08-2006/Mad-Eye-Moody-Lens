/**
 * Single aligned row in the hexadecimal + ASCII dump table.
 */

import React from "react";
import type {
  BytesPerRow,
  HexSearchMatch,
  HexSelectionRange,
  HexSignatureHighlight,
} from "../types/hex-viewer.types";
import { byteToAsciiChar, isPrintableAscii } from "../utils/ascii-format";
import { rangeContainsOffset } from "../utils/byte-range";
import { formatByteHex, formatOffsetHex } from "../utils/hex-format";

interface HexRowProps {
  rowOffset: number;
  rowBytes: Uint8Array;
  bytesPerRow: BytesPerRow;
  offsetDigits: number;
  selection: HexSelectionRange | null;
  signatureHighlight: HexSignatureHighlight | null;
  activeMatch: HexSearchMatch | null;
  windowMatches: HexSearchMatch[];
  onSelectByte: (offset: number, extend: boolean) => void;
  onKeyNavigateByte: (offset: number, extend: boolean) => void;
}

function getHighlightClass(
  offset: number,
  selection: HexSelectionRange | null,
  signatureHighlight: HexSignatureHighlight | null,
  activeMatch: HexSearchMatch | null,
  windowMatches: HexSearchMatch[]
): string {
  if (selection && offset >= selection.start && offset <= selection.end) {
    return "hex-cell--selected";
  }
  if (activeMatch && rangeContainsOffset(offset, activeMatch.offset, activeMatch.length)) {
    return "hex-cell--active-match";
  }
  if (signatureHighlight && rangeContainsOffset(offset, signatureHighlight.offset, signatureHighlight.length)) {
    return "hex-cell--signature";
  }
  for (const match of windowMatches) {
    if (rangeContainsOffset(offset, match.offset, match.length)) {
      return "hex-cell--match";
    }
  }
  return "";
}

export const HexRow = React.memo(function HexRow({
  rowOffset,
  rowBytes,
  bytesPerRow,
  offsetDigits,
  selection,
  signatureHighlight,
  activeMatch,
  windowMatches,
  onSelectByte,
  onKeyNavigateByte,
}: HexRowProps) {
  const groups: number[][] = [];
  for (let start = 0; start < bytesPerRow; start += 8) {
    const indices: number[] = [];
    for (let i = start; i < start + 8 && i < bytesPerRow; i++) {
      indices.push(i);
    }
    groups.push(indices);
  }

  const handleKeyDown = (event: React.KeyboardEvent, byteOffset: number) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      onKeyNavigateByte(byteOffset + 1, event.shiftKey);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      onKeyNavigateByte(byteOffset - 1, event.shiftKey);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      onKeyNavigateByte(byteOffset + bytesPerRow, event.shiftKey);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      onKeyNavigateByte(byteOffset - bytesPerRow, event.shiftKey);
    }
  };

  return (
    <tr className="hex-grid-row">
      <td className="hex-col-offset">{formatOffsetHex(rowOffset, offsetDigits)}</td>

      <td className="hex-col-bytes">
        {groups.map((group, groupIdx) => (
          <span
            key={groupIdx}
            className={`hex-byte-group ${groupIdx > 0 ? "hex-byte-group--gap" : ""}`}
          >
            {group.map((colIdx) => {
              if (colIdx >= rowBytes.length) {
                return (
                  <span key={colIdx} className="hex-byte-cell hex-byte-cell--empty" aria-hidden="true">
                    00
                  </span>
                );
              }
              const byteVal = rowBytes[colIdx];
              const absOffset = rowOffset + colIdx;
              const highlightCls = getHighlightClass(
                absOffset,
                selection,
                signatureHighlight,
                activeMatch,
                windowMatches
              );
              const hexText = formatByteHex(byteVal);

              return (
                <button
                  key={colIdx}
                  type="button"
                  className={`hex-byte-cell ${highlightCls}`}
                  onClick={(e) => onSelectByte(absOffset, e.shiftKey)}
                  onKeyDown={(e) => handleKeyDown(e, absOffset)}
                  title={`Offset 0x${formatOffsetHex(absOffset, offsetDigits)} (${absOffset}) · 0x${hexText} (${byteVal})`}
                  aria-label={`Byte at offset 0x${formatOffsetHex(absOffset, 1)}: ${hexText}`}
                >
                  {hexText}
                </button>
              );
            })}
          </span>
        ))}
      </td>

      <td className="hex-col-ascii">
        {Array.from({ length: bytesPerRow }, (_, colIdx) => {
          if (colIdx >= rowBytes.length) {
            return (
              <span key={colIdx} className="hex-ascii-cell hex-ascii-cell--empty" aria-hidden="true">
                .
              </span>
            );
          }
          const byteVal = rowBytes[colIdx];
          const absOffset = rowOffset + colIdx;
          const printable = isPrintableAscii(byteVal);
          const highlightCls = getHighlightClass(
            absOffset,
            selection,
            signatureHighlight,
            activeMatch,
            windowMatches
          );

          return (
            <button
              key={colIdx}
              type="button"
              tabIndex={-1}
              className={`hex-ascii-cell ${printable ? "" : "hex-ascii-cell--nonprint"} ${highlightCls}`}
              onClick={(e) => onSelectByte(absOffset, e.shiftKey)}
              aria-hidden="true"
            >
              {byteToAsciiChar(byteVal)}
            </button>
          );
        })}
      </td>
    </tr>
  );
});
