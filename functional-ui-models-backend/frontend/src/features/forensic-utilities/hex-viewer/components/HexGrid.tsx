/**
 * Scrollable hexadecimal and ASCII dump table for the bounded visible window.
 */

import { useMemo } from "react";
import type { RefObject } from "react";
import type {
  BytesPerRow,
  HexSearchMatch,
  HexSelectionRange,
  HexSignatureHighlight,
} from "../types/hex-viewer.types";
import { formatByteHex } from "../utils/hex-format";
import { HexRow } from "./HexRow";

interface HexGridProps {
  windowOffset: number;
  windowBytes: Uint8Array;
  fileSize: number;
  bytesPerRow: BytesPerRow;
  selection: HexSelectionRange | null;
  signatureHighlight: HexSignatureHighlight | null;
  searchMatches: HexSearchMatch[];
  activeMatchIndex: number;
  isLoading: boolean;
  onSelectByte: (offset: number, extend: boolean) => void;
  onKeyNavigateByte: (offset: number, extend: boolean) => void;
  gridContainerRef?: RefObject<HTMLDivElement>;
}

export function HexGrid({
  windowOffset,
  windowBytes,
  fileSize,
  bytesPerRow,
  selection,
  signatureHighlight,
  searchMatches,
  activeMatchIndex,
  isLoading,
  onSelectByte,
  onKeyNavigateByte,
  gridContainerRef,
}: HexGridProps) {
  const offsetDigits = Math.max(8, Math.max(0, fileSize - 1).toString(16).length);

  // Filter matches overlapping the currently rendered window so rows don't scan all matches
  const windowMatches = useMemo(() => {
    const windowEnd = windowOffset + windowBytes.length;
    return searchMatches.filter(
      (m) => m.offset < windowEnd && m.offset + m.length > windowOffset
    );
  }, [searchMatches, windowBytes.length, windowOffset]);

  const activeMatch = activeMatchIndex >= 0 ? searchMatches[activeMatchIndex] ?? null : null;

  const headerGroups: number[][] = [];
  for (let start = 0; start < bytesPerRow; start += 8) {
    const indices: number[] = [];
    for (let i = start; i < start + 8 && i < bytesPerRow; i++) {
      indices.push(i);
    }
    headerGroups.push(indices);
  }

  if (fileSize === 0) {
    return (
      <section className="hex-card" aria-label="Hexadecimal byte dump">
        <div className="hex-empty-state" style={{ padding: "28px 20px" }}>
          <h3 className="hex-empty-title" style={{ marginTop: 0 }}>Empty File (0 Bytes)</h3>
          <p className="hex-empty-desc">
            The selected file contains 0 bytes. There are no hexadecimal bytes to render.
          </p>
        </div>
      </section>
    );
  }

  const rowCount = Math.ceil(windowBytes.length / bytesPerRow);
  const rows: Array<{ rowOffset: number; rowBytes: Uint8Array }> = [];
  for (let r = 0; r < rowCount; r++) {
    const start = r * bytesPerRow;
    const end = Math.min(windowBytes.length, start + bytesPerRow);
    rows.push({
      rowOffset: windowOffset + start,
      rowBytes: windowBytes.subarray(start, end),
    });
  }

  return (
    <section className="hex-card" style={{ padding: "16px" }} aria-label="Hexadecimal byte dump">
      {isLoading && (
        <div className="hex-inline-info" role="status" style={{ marginBottom: "10px", marginTop: 0 }}>
          Loading byte window…
        </div>
      )}

      <div ref={gridContainerRef} className="hex-grid-scroll">
        <table className="hex-grid-table">
          <thead>
            <tr className="hex-grid-header">
              <th scope="col" className="hex-col-offset" style={{ textAlign: "left" }}>
                OFFSET
              </th>
              <th scope="col" className="hex-col-bytes" style={{ textAlign: "left" }}>
                {headerGroups.map((group, groupIdx) => (
                  <span
                    key={groupIdx}
                    className={`hex-byte-group ${groupIdx > 0 ? "hex-byte-group--gap" : ""}`}
                  >
                    {group.map((colIdx) => (
                      <span key={colIdx} className="hex-byte-cell" style={{ cursor: "default" }}>
                        {formatByteHex(colIdx)}
                      </span>
                    ))}
                  </span>
                ))}
              </th>
              <th scope="col" className="hex-col-ascii" style={{ textAlign: "left" }}>
                ASCII
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <HexRow
                key={row.rowOffset}
                rowOffset={row.rowOffset}
                rowBytes={row.rowBytes}
                bytesPerRow={bytesPerRow}
                offsetDigits={offsetDigits}
                selection={selection}
                signatureHighlight={signatureHighlight}
                activeMatch={activeMatch}
                windowMatches={windowMatches}
                onSelectByte={onSelectByte}
                onKeyNavigateByte={onKeyNavigateByte}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
