/**
 * Inspector panel for selected byte(s) with safe clipboard copy controls.
 */

import { useState } from "react";
import type { HexSelectionRange } from "../types/hex-viewer.types";
import { formatBytesAscii } from "../utils/ascii-format";
import { formatBytesHex, formatOffsetHex } from "../utils/hex-format";

interface HexSelectionDetailsProps {
  selection: HexSelectionRange | null;
  selectionBytes: Uint8Array;
  selectionError: string | null;
  onClearSelection: () => void;
}

async function safeCopyText(value: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

export function HexSelectionDetails({
  selection,
  selectionBytes,
  selectionError,
  onClearSelection,
}: HexSelectionDetailsProps) {
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  if (!selection) {
    return (
      <section className="hex-card" aria-label="Byte selection details">
        <h3 className="hex-card-title">Selection Inspector</h3>
        <p className="hex-card-sub">
          Click any byte in the grid to inspect it, or hold <strong>Shift</strong> and click another byte to select a range.
        </p>
      </section>
    );
  }

  const byteCount = selection.end - selection.start + 1;
  const hexValue = formatBytesHex(selectionBytes);
  const asciiValue = formatBytesAscii(selectionBytes);
  const offsetText =
    selection.start === selection.end
      ? `0x${formatOffsetHex(selection.start, 1)}`
      : `0x${formatOffsetHex(selection.start, 1)} - 0x${formatOffsetHex(selection.end, 1)}`;

  const handleCopy = async (label: string, text: string) => {
    const ok = await safeCopyText(text);
    setCopyFeedback(ok ? `${label} copied to clipboard.` : `Clipboard unavailable; copy ${label} manually.`);
    setTimeout(() => setCopyFeedback(null), 2200);
  };

  return (
    <section className="hex-card" aria-label="Byte selection details">
      <div className="hex-toolbar-top" style={{ marginBottom: "14px" }}>
        <div>
          <h3 className="hex-card-title">Selection Inspector</h3>
          <p className="hex-card-sub">
            Exact selected offsets and printable ASCII/HEX representations.
          </p>
        </div>
        <button type="button" className="hex-btn-secondary" onClick={onClearSelection}>
          Clear Selection
        </button>
      </div>

      <div className="hex-selection-grid">
        <div className="hex-meta-cell">
          <span className="hex-meta-label">Start Offset</span>
          <span className="hex-meta-value hex-mono">
            0x{formatOffsetHex(selection.start, 1)} ({selection.start.toLocaleString()})
          </span>
        </div>
        <div className="hex-meta-cell">
          <span className="hex-meta-label">End Offset</span>
          <span className="hex-meta-value hex-mono">
            0x{formatOffsetHex(selection.end, 1)} ({selection.end.toLocaleString()})
          </span>
        </div>
        <div className="hex-meta-cell">
          <span className="hex-meta-label">Selected Byte Count</span>
          <span className="hex-meta-value hex-mono">{byteCount.toLocaleString()} byte(s)</span>
        </div>
      </div>

      {selectionError ? (
        <div className="hex-inline-error" role="alert">
          {selectionError}
        </div>
      ) : (
        <>
          <div className="hex-selection-preview hex-mono">
            <div>
              <strong>HEX:</strong> {hexValue || "(none)"}
            </div>
            <div style={{ marginTop: "6px" }}>
              <strong>ASCII:</strong> {asciiValue || "(none)"}
            </div>
          </div>

          <div className="hex-control-group">
            <button
              type="button"
              className="hex-btn-secondary"
              disabled={!hexValue}
              onClick={() => handleCopy("HEX bytes", hexValue)}
            >
              Copy HEX
            </button>
            <button
              type="button"
              className="hex-btn-secondary"
              disabled={!asciiValue}
              onClick={() => handleCopy("ASCII text", asciiValue)}
            >
              Copy ASCII
            </button>
            <button
              type="button"
              className="hex-btn-secondary"
              onClick={() => handleCopy("Offset", offsetText)}
            >
              Copy Offset
            </button>
            {copyFeedback && (
              <span className="hex-inline-info" style={{ marginTop: 0 }} role="status">
                {copyFeedback}
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
