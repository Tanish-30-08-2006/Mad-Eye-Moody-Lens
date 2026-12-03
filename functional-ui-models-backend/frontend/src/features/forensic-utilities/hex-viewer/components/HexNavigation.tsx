/**
 * Windowed pagination and hex/decimal offset jump controls.
 */

import React, { useState } from "react";
import type { OffsetRadix } from "../types/hex-viewer.types";
import { computePageRange } from "../utils/byte-range";
import { formatOffsetHex, parseOffsetInput } from "../utils/hex-format";

interface HexNavigationProps {
  windowOffset: number;
  windowLength: number;
  windowSize: number;
  fileSize: number;
  isLoading: boolean;
  onFirst: () => void;
  onPrev: () => void;
  onNext: () => void;
  onLast: () => void;
  onJumpToOffset: (offset: number) => void;
}

export function HexNavigation({
  windowOffset,
  windowLength,
  windowSize,
  fileSize,
  isLoading,
  onFirst,
  onPrev,
  onNext,
  onLast,
  onJumpToOffset,
}: HexNavigationProps) {
  const [offsetInput, setOffsetInput] = useState("");
  const [radix, setRadix] = useState<OffsetRadix>("hex");
  const [offsetError, setOffsetError] = useState<string | null>(null);

  const range = computePageRange(windowOffset, windowLength, fileSize);
  const canPrev = windowOffset > 0 && !isLoading;
  const canNext = windowOffset + windowSize < fileSize && !isLoading;

  const handleJump = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseOffsetInput(offsetInput, radix, fileSize);
    if (!parsed.valid) {
      setOffsetError(parsed.error);
      return;
    }
    setOffsetError(null);
    onJumpToOffset(parsed.offset);
  };

  const rangeSummary =
    fileSize === 0
      ? "0 bytes (empty file)"
      : `0x${formatOffsetHex(range.start)} – 0x${formatOffsetHex(Math.max(0, range.end - 1))} (${range.start.toLocaleString()} – ${(
          range.end - 1
        ).toLocaleString()} of ${fileSize.toLocaleString()} bytes)`;

  return (
    <section className="hex-card" aria-label="Offset navigation">
      <div className="hex-controls-row">
        <div className="hex-control-group">
          <button
            type="button"
            className="hex-btn-secondary"
            disabled={!canPrev}
            onClick={onFirst}
            aria-label="Go to first window"
          >
            ⇤ First
          </button>
          <button
            type="button"
            className="hex-btn-secondary"
            disabled={!canPrev}
            onClick={onPrev}
            aria-label="Previous byte window"
          >
            ← Prev Page
          </button>
          <button
            type="button"
            className="hex-btn-secondary"
            disabled={!canNext}
            onClick={onNext}
            aria-label="Next byte window"
          >
            Next Page →
          </button>
          <button
            type="button"
            className="hex-btn-secondary"
            disabled={!canNext && windowOffset + windowLength >= fileSize}
            onClick={onLast}
            aria-label="Go to last window"
          >
            Last ⇥
          </button>
        </div>

        <form className="hex-control-group" onSubmit={handleJump}>
          <select
            className="hex-input"
            style={{ minWidth: "96px" }}
            value={radix}
            onChange={(e) => {
              setRadix(e.target.value as OffsetRadix);
              setOffsetError(null);
            }}
            aria-label="Jump offset radix"
          >
            <option value="hex">Hex</option>
            <option value="decimal">Decimal</option>
          </select>
          <input
            type="text"
            className="hex-input hex-mono"
            value={offsetInput}
            onChange={(e) => {
              setOffsetInput(e.target.value);
              if (offsetError) setOffsetError(null);
            }}
            placeholder={radix === "hex" ? "e.g. 0x100 or 100" : "e.g. 256"}
            aria-label="Jump to byte offset"
          />
          <button type="submit" className="hex-btn-primary" disabled={fileSize === 0 || isLoading}>
            Jump
          </button>
        </form>
      </div>

      <div className="hex-inline-info hex-mono">
        Displayed range: {rangeSummary}
      </div>

      {offsetError && (
        <div className="hex-inline-error" role="alert">
          {offsetError}
        </div>
      )}
    </section>
  );
}
