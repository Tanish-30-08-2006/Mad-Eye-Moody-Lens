/**
 * Hexadecimal byte-sequence and case-insensitive ASCII search controls.
 */

import React from "react";
import type { HexSearchMatch, HexSearchMode } from "../types/hex-viewer.types";
import { formatFileSize, formatOffsetHex } from "../utils/hex-format";
import { MAX_SEARCH_SCAN_BYTES } from "../services/hex-search.service";

interface HexSearchProps {
  mode: HexSearchMode;
  query: string;
  matches: HexSearchMatch[];
  activeMatchIndex: number;
  isSearching: boolean;
  searchError: string | null;
  searchTruncated: boolean;
  searchedBytes: number;
  fileSize: number;
  onModeChange: (mode: HexSearchMode) => void;
  onQueryChange: (query: string) => void;
  onSearch: (mode: HexSearchMode, query: string) => void;
  onCancelSearch: () => void;
  onPrevMatch: () => void;
  onNextMatch: () => void;
}

export function HexSearch({
  mode,
  query,
  matches,
  activeMatchIndex,
  isSearching,
  searchError,
  searchTruncated,
  searchedBytes,
  fileSize,
  onModeChange,
  onQueryChange,
  onSearch,
  onCancelSearch,
  onPrevMatch,
  onNextMatch,
}: HexSearchProps) {
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSearch(mode, query);
  };

  const activeMatch = activeMatchIndex >= 0 ? matches[activeMatchIndex] : null;

  return (
    <section className="hex-card" aria-label="Binary search">
      <div className="hex-controls-row">
        <form className="hex-control-group" onSubmit={handleSubmit}>
          <select
            className="hex-input"
            style={{ minWidth: "110px" }}
            value={mode}
            onChange={(e) => onModeChange(e.target.value as HexSearchMode)}
            aria-label="Search mode"
          >
            <option value="hex">HEX Bytes</option>
            <option value="ascii">ASCII Text</option>
          </select>

          <input
            type="text"
            className="hex-input hex-mono"
            style={{ minWidth: "240px" }}
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={mode === "hex" ? "e.g. FF D8 FF E0 or 504B0304" : "e.g. IHDR (case-insensitive)"}
            aria-label="Search query"
          />

          <button type="submit" className="hex-btn-primary" disabled={fileSize === 0 || isSearching}>
            {isSearching ? "Searching…" : "Search"}
          </button>

          {isSearching && (
            <button type="button" className="hex-btn-secondary" onClick={onCancelSearch}>
              Cancel
            </button>
          )}
        </form>

        <div className="hex-control-group">
          <button
            type="button"
            className="hex-btn-secondary"
            disabled={matches.length === 0 || isSearching}
            onClick={onPrevMatch}
            aria-label="Previous search match"
          >
            ← Prev Match
          </button>
          <span className="hex-meta-value hex-mono" aria-live="polite">
            {matches.length > 0 ? `${activeMatchIndex + 1} / ${matches.length}` : "0 matches"}
          </span>
          <button
            type="button"
            className="hex-btn-secondary"
            disabled={matches.length === 0 || isSearching}
            onClick={onNextMatch}
            aria-label="Next search match"
          >
            Next Match →
          </button>
        </div>
      </div>

      {searchError && (
        <div className="hex-inline-error" role="alert">
          {searchError}
        </div>
      )}

      {!searchError && searchedBytes > 0 && !isSearching && (
        <div className="hex-inline-info hex-mono">
          {matches.length > 0 && activeMatch
            ? `Active match at offset 0x${formatOffsetHex(activeMatch.offset, 1)} (${activeMatch.offset.toLocaleString()} decimal), length ${activeMatch.length} byte(s).`
            : `No matches found across ${formatFileSize(searchedBytes)}.`}
          {searchTruncated &&
            ` Search capped at ${matches.length} matches or ${formatFileSize(MAX_SEARCH_SCAN_BYTES)} scan limit.`}
        </div>
      )}
    </section>
  );
}
