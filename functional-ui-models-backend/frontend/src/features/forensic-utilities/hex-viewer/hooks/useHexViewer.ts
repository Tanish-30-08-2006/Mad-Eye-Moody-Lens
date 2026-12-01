/**
 * React state & async orchestration hook for the Hexadecimal File Viewer.
 * Coordinates bounded File.slice() window reads, offset navigation, byte selection,
 * stale-request discarding, and cancellable chunked search.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  BytesPerRow,
  HexFileMetadata,
  HexSearchMatch,
  HexSearchMode,
  HexSelectionRange,
  HexSignatureHighlight,
} from "../types/hex-viewer.types";
import {
  extractHexFileMetadata,
  readHexWindow,
  readSelectionSlice,
  validateHexFile,
} from "../services/hex-reader.service";
import { searchFileBytes } from "../services/hex-search.service";
import {
  clampWindowOffset,
  DEFAULT_BYTES_PER_ROW,
  DEFAULT_WINDOW_BYTES,
  getLastWindowOffset,
  getNextWindowOffset,
  getPrevWindowOffset,
  normalizeSelectionRange,
} from "../utils/byte-range";

export function useHexViewer() {
  const [file, setFile] = useState<File | null>(null);
  const [fileInfo, setFileInfo] = useState<HexFileMetadata | null>(null);
  const [bytesPerRow, setBytesPerRowState] = useState<BytesPerRow>(DEFAULT_BYTES_PER_ROW);
  const [windowOffset, setWindowOffset] = useState(0);
  const [windowBytes, setWindowBytes] = useState<Uint8Array>(new Uint8Array(0));
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [signatureHighlight, setSignatureHighlight] = useState<HexSignatureHighlight | null>(null);

  const [selection, setSelection] = useState<HexSelectionRange | null>(null);
  const [selectionBytes, setSelectionBytes] = useState<Uint8Array>(new Uint8Array(0));
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const selectionAnchorRef = useRef<number | null>(null);

  const [searchMode, setSearchMode] = useState<HexSearchMode>("hex");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatches, setSearchMatches] = useState<HexSearchMatch[]>([]);
  const [activeMatchIndex, setActiveMatchIndex] = useState(-1);
  const [searchTruncated, setSearchTruncated] = useState(false);
  const [searchedBytes, setSearchedBytes] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const windowSize = DEFAULT_WINDOW_BYTES;
  const loadSeqRef = useRef(0);
  const selectionSeqRef = useRef(0);
  const searchSeqRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);

  const cancelOngoingSearch = useCallback(() => {
    searchSeqRef.current++;
    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
      searchAbortRef.current = null;
    }
    setIsSearching(false);
  }, []);

  // Abort background search cleanly on unmount
  useEffect(() => {
    return () => {
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
      }
    };
  }, []);

  const loadWindow = useCallback(
    async (targetFile: File, targetOffset: number) => {
      const seq = ++loadSeqRef.current;
      setIsLoading(true);
      setError(null);
      try {
        const result = await readHexWindow(targetFile, targetOffset, windowSize);
        if (seq !== loadSeqRef.current) return;
        setWindowOffset(result.offset);
        setWindowBytes(result.bytes);
      } catch (err: unknown) {
        if (seq !== loadSeqRef.current) return;
        setError(err instanceof Error ? err.message : "Failed to read file bytes.");
      } finally {
        if (seq === loadSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [windowSize]
  );

  const clearFile = useCallback(() => {
    loadSeqRef.current++;
    selectionSeqRef.current++;
    cancelOngoingSearch();
    setFile(null);
    setFileInfo(null);
    setWindowOffset(0);
    setWindowBytes(new Uint8Array(0));
    setIsLoading(false);
    setError(null);
    setSignatureHighlight(null);
    setSelection(null);
    setSelectionBytes(new Uint8Array(0));
    setSelectionError(null);
    selectionAnchorRef.current = null;
    setSearchQuery("");
    setSearchMatches([]);
    setActiveMatchIndex(-1);
    setSearchTruncated(false);
    setSearchedBytes(0);
    setSearchError(null);
  }, [cancelOngoingSearch]);

  const loadFile = useCallback(
    async (nextFile: File, highlight: HexSignatureHighlight | null = null) => {
      cancelOngoingSearch();
      selectionSeqRef.current++;
      setSelection(null);
      setSelectionBytes(new Uint8Array(0));
      setSelectionError(null);
      selectionAnchorRef.current = null;
      setSearchMatches([]);
      setActiveMatchIndex(-1);
      setSearchTruncated(false);
      setSearchedBytes(0);
      setSearchError(null);

      const validation = validateHexFile(nextFile);
      if (!validation.valid) {
        loadSeqRef.current++;
        setFile(null);
        setFileInfo(null);
        setWindowOffset(0);
        setWindowBytes(new Uint8Array(0));
        setSignatureHighlight(null);
        setError(validation.error);
        return;
      }

      const meta = extractHexFileMetadata(nextFile);
      setFile(nextFile);
      setFileInfo(meta);
      setSignatureHighlight(highlight);

      const initialOffset =
        highlight && nextFile.size > 0
          ? clampWindowOffset(highlight.offset, nextFile.size, windowSize, bytesPerRow)
          : 0;

      await loadWindow(nextFile, initialOffset);

      // Select highlighted signature bytes automatically if launched with valid highlight
      if (highlight && highlight.length > 0 && nextFile.size > 0 && highlight.offset < nextFile.size) {
        const range = normalizeSelectionRange(
          highlight.offset,
          highlight.offset + highlight.length - 1,
          nextFile.size
        );
        if (range) {
          selectionAnchorRef.current = range.start;
          setSelection(range);
          try {
            const bytes = await readSelectionSlice(nextFile, range.start, range.end);
            setSelectionBytes(bytes);
          } catch {
            // Selection preview fallback handled gracefully
          }
        }
      }
    },
    [bytesPerRow, cancelOngoingSearch, loadWindow, windowSize]
  );

  const goToOffset = useCallback(
    async (byteOffset: number) => {
      if (!file || file.size === 0) return;
      const target = clampWindowOffset(byteOffset, file.size, windowSize, bytesPerRow);
      await loadWindow(file, target);
    },
    [bytesPerRow, file, loadWindow, windowSize]
  );

  const nextPage = useCallback(async () => {
    if (!file || file.size === 0) return;
    const next = getNextWindowOffset(windowOffset, windowSize, file.size);
    if (next !== windowOffset) {
      await loadWindow(file, next);
    }
  }, [file, loadWindow, windowOffset, windowSize]);

  const prevPage = useCallback(async () => {
    if (!file || file.size === 0) return;
    const prev = getPrevWindowOffset(windowOffset, windowSize);
    if (prev !== windowOffset) {
      await loadWindow(file, prev);
    }
  }, [file, loadWindow, windowOffset, windowSize]);

  const goFirst = useCallback(async () => {
    if (!file) return;
    await loadWindow(file, 0);
  }, [file, loadWindow]);

  const goLast = useCallback(async () => {
    if (!file || file.size === 0) return;
    const last = getLastWindowOffset(file.size, windowSize, bytesPerRow);
    await loadWindow(file, last);
  }, [bytesPerRow, file, loadWindow, windowSize]);

  const setBytesPerRow = useCallback(
    async (nextWidth: BytesPerRow) => {
      setBytesPerRowState(nextWidth);
      if (file && file.size > 0) {
        const aligned = clampWindowOffset(windowOffset, file.size, windowSize, nextWidth);
        if (aligned !== windowOffset) {
          await loadWindow(file, aligned);
        }
      }
    },
    [file, loadWindow, windowOffset, windowSize]
  );

  const selectByte = useCallback(
    async (byteOffset: number, extend = false) => {
      if (!file || file.size === 0) return;
      const anchor = extend && selectionAnchorRef.current !== null ? selectionAnchorRef.current : byteOffset;
      if (!extend || selectionAnchorRef.current === null) {
        selectionAnchorRef.current = byteOffset;
      }
      const range = normalizeSelectionRange(anchor, byteOffset, file.size);
      if (!range) return;

      setSelection(range);
      setSelectionError(null);

      // Fast path when entire selection lies inside the already-loaded visible window
      if (range.start >= windowOffset && range.end < windowOffset + windowBytes.length) {
        const relStart = range.start - windowOffset;
        const relEnd = range.end - windowOffset + 1;
        setSelectionBytes(windowBytes.subarray(relStart, relEnd));
        return;
      }

      const seq = ++selectionSeqRef.current;
      try {
        const bytes = await readSelectionSlice(file, range.start, range.end);
        if (seq !== selectionSeqRef.current) return;
        setSelectionBytes(bytes);
      } catch (err: unknown) {
        if (seq !== selectionSeqRef.current) return;
        setSelectionBytes(new Uint8Array(0));
        setSelectionError(err instanceof Error ? err.message : "Unable to read selection bytes.");
      }
    },
    [file, windowBytes, windowOffset]
  );

  const clearSelection = useCallback(() => {
    selectionSeqRef.current++;
    selectionAnchorRef.current = null;
    setSelection(null);
    setSelectionBytes(new Uint8Array(0));
    setSelectionError(null);
  }, []);

  const jumpToHighlight = useCallback(async () => {
    if (!file || !signatureHighlight) return;
    await goToOffset(signatureHighlight.offset);
    if (signatureHighlight.length > 0 && file.size > 0) {
      const range = normalizeSelectionRange(
        signatureHighlight.offset,
        signatureHighlight.offset + signatureHighlight.length - 1,
        file.size
      );
      if (range) {
        selectionAnchorRef.current = range.start;
        setSelection(range);
        setSelectionError(null);
        try {
          const bytes = await readSelectionSlice(file, range.start, range.end);
          setSelectionBytes(bytes);
        } catch {
          // Ignore selection read error on jump
        }
      }
    }
  }, [file, goToOffset, signatureHighlight]);

  const focusMatch = useCallback(
    async (matches: HexSearchMatch[], idx: number) => {
      if (!file || idx < 0 || idx >= matches.length) return;
      const match = matches[idx];
      setActiveMatchIndex(idx);
      const targetWin = clampWindowOffset(match.offset, file.size, windowSize, bytesPerRow);
      await loadWindow(file, targetWin);
      const range = normalizeSelectionRange(match.offset, match.offset + match.length - 1, file.size);
      if (range) {
        selectionAnchorRef.current = range.start;
        setSelection(range);
        setSelectionError(null);
        try {
          const bytes = await readSelectionSlice(file, range.start, range.end);
          setSelectionBytes(bytes);
        } catch {
          // Non-fatal
        }
      }
    },
    [bytesPerRow, file, loadWindow, windowSize]
  );

  const runSearch = useCallback(
    async (mode: HexSearchMode, query: string) => {
      if (!file) return;
      cancelOngoingSearch();
      const seq = ++searchSeqRef.current;
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setSearchMode(mode);
      setSearchQuery(query);
      setIsSearching(true);
      setSearchError(null);
      setSearchMatches([]);
      setActiveMatchIndex(-1);
      setSearchTruncated(false);
      setSearchedBytes(0);

      try {
        const res = await searchFileBytes(file, mode, query, { signal: controller.signal });
        if (seq !== searchSeqRef.current) return;
        setSearchMatches(res.matches);
        setSearchTruncated(res.truncated);
        setSearchedBytes(res.searchedBytes);
        if (res.matches.length > 0) {
          await focusMatch(res.matches, 0);
        }
      } catch (err: unknown) {
        if (seq !== searchSeqRef.current) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setSearchError(err instanceof Error ? err.message : "Search failed.");
      } finally {
        if (seq === searchSeqRef.current) {
          searchAbortRef.current = null;
          setIsSearching(false);
        }
      }
    },
    [cancelOngoingSearch, file, focusMatch]
  );

  const nextMatch = useCallback(async () => {
    if (searchMatches.length === 0) return;
    const nextIdx = (activeMatchIndex + 1) % searchMatches.length;
    await focusMatch(searchMatches, nextIdx);
  }, [activeMatchIndex, focusMatch, searchMatches]);

  const prevMatch = useCallback(async () => {
    if (searchMatches.length === 0) return;
    const prevIdx = (activeMatchIndex - 1 + searchMatches.length) % searchMatches.length;
    await focusMatch(searchMatches, prevIdx);
  }, [activeMatchIndex, focusMatch, searchMatches]);

  return {
    file,
    fileInfo,
    bytesPerRow,
    windowOffset,
    windowSize,
    windowBytes,
    isLoading,
    error,
    signatureHighlight,
    selection,
    selectionBytes,
    selectionError,
    searchMode,
    searchQuery,
    searchMatches,
    activeMatchIndex,
    searchTruncated,
    searchedBytes,
    isSearching,
    searchError,
    loadFile,
    clearFile,
    setBytesPerRow,
    goToOffset,
    nextPage,
    prevPage,
    goFirst,
    goLast,
    selectByte,
    clearSelection,
    jumpToHighlight,
    runSearch,
    cancelOngoingSearch,
    nextMatch,
    prevMatch,
    setSearchMode,
    setSearchQuery,
  };
}
