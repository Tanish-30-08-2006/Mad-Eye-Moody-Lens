/**
 * Chunked, overlapping binary search service for hexadecimal byte sequences and ASCII strings.
 *
 * Uses bounded File.slice() chunks with an exact (patternLength - 1) tail overlap so matches
 * spanning chunk boundaries are never missed or duplicated, while keeping memory usage fixed.
 */

import type { HexSearchMatch, HexSearchMode, HexSearchResult } from "../types/hex-viewer.types.ts";
import type { InspectableHexFile } from "./hex-reader.service.ts";
import { validateHexFile } from "./hex-reader.service.ts";

export const SEARCH_CHUNK_BYTES = 262144; // 256 KB per File.slice() read
export const MAX_SEARCH_QUERY_BYTES = 128;
export const MAX_SEARCH_MATCHES = 1000;
export const MAX_SEARCH_SCAN_BYTES = 256 * 1024 * 1024; // 256 MB search scan cap

export interface SearchFileOptions {
  chunkSize?: number;
  maxMatches?: number;
  maxScanBytes?: number;
  signal?: AbortSignal;
}

export function parseHexSearchQuery(
  rawQuery: string
): { valid: true; bytes: Uint8Array } | { valid: false; error: string } {
  const trimmed = String(rawQuery ?? "").trim();
  if (!trimmed) {
    return { valid: false, error: "Enter one or more hexadecimal bytes (e.g. FF D8 FF)." };
  }

  // Strip whitespace and optional 0x prefixes on space/comma-separated byte tokens
  const tokens = trimmed.split(/[\s,]+/).filter(Boolean);
  let normalized = "";
  for (const token of tokens) {
    const clean = /^0x/i.test(token) ? token.slice(2) : token;
    if (!clean) {
      return { valid: false, error: "Incomplete '0x' byte token in hexadecimal search query." };
    }
    normalized += clean;
  }

  if (!/^[0-9a-f]+$/i.test(normalized)) {
    return { valid: false, error: "Hexadecimal query must contain only digits 0–9, letters A–F, and spaces." };
  }
  if (normalized.length % 2 !== 0) {
    return { valid: false, error: "Hexadecimal query must have an even number of hex digits (2 digits per byte)." };
  }

  const byteLen = normalized.length / 2;
  if (byteLen > MAX_SEARCH_QUERY_BYTES) {
    return {
      valid: false,
      error: `Hexadecimal query exceeds the ${MAX_SEARCH_QUERY_BYTES}-byte search limit.`,
    };
  }

  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = Number.parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return { valid: true, bytes };
}

export function parseAsciiSearchQuery(
  rawQuery: string
): { valid: true; bytes: Uint8Array } | { valid: false; error: string } {
  const query = String(rawQuery ?? "");
  if (!query) {
    return { valid: false, error: "Enter ASCII text to search." };
  }
  const encoded = new TextEncoder().encode(query);
  if (encoded.length === 0) {
    return { valid: false, error: "Enter ASCII text to search." };
  }
  if (encoded.length > MAX_SEARCH_QUERY_BYTES) {
    return {
      valid: false,
      error: `Search query exceeds the ${MAX_SEARCH_QUERY_BYTES}-byte limit.`,
    };
  }
  return { valid: true, bytes: encoded };
}

function normalizeAsciiCaseByte(byte: number): number {
  return byte >= 0x41 && byte <= 0x5a ? byte + 0x20 : byte;
}

function createAbortError(): Error {
  const err = new Error("Search cancelled.");
  err.name = "AbortError";
  return err;
}

export async function searchFileBytes(
  file: InspectableHexFile,
  mode: HexSearchMode,
  rawQuery: string,
  options: SearchFileOptions = {}
): Promise<HexSearchResult> {
  const validation = validateHexFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const parsed =
    mode === "hex" ? parseHexSearchQuery(rawQuery) : parseAsciiSearchQuery(rawQuery);
  if (!parsed.valid) {
    throw new Error(parsed.error);
  }

  const pattern = parsed.bytes;
  if (mode === "ascii") {
    for (let i = 0; i < pattern.length; i++) {
      pattern[i] = normalizeAsciiCaseByte(pattern[i]);
    }
  }

  const signal = options.signal;
  if (signal?.aborted) {
    throw createAbortError();
  }

  const scanLimit = Math.min(file.size, options.maxScanBytes ?? MAX_SEARCH_SCAN_BYTES);
  const maxMatches = options.maxMatches ?? MAX_SEARCH_MATCHES;
  const chunkSize = Math.max(pattern.length, options.chunkSize ?? SEARCH_CHUNK_BYTES);

  if (file.size === 0 || pattern.length > scanLimit) {
    return {
      matches: [],
      truncated: file.size > scanLimit,
      searchedBytes: scanLimit,
    };
  }

  const matches: HexSearchMatch[] = [];
  let truncated = false;
  let cursor = 0;
  let chunksRead = 0;

  while (cursor < scanLimit) {
    if (signal?.aborted) {
      throw createAbortError();
    }

    const sliceEnd = Math.min(scanLimit, cursor + chunkSize);
    const buf = await file.slice(cursor, sliceEnd).arrayBuffer();
    if (signal?.aborted) {
      throw createAbortError();
    }

    const chunk = new Uint8Array(buf);
    const maxStart = chunk.length - pattern.length;

    for (let i = 0; i <= maxStart; i++) {
      let matched = true;
      for (let j = 0; j < pattern.length; j++) {
        const b = mode === "ascii" ? normalizeAsciiCaseByte(chunk[i + j]) : chunk[i + j];
        if (b !== pattern[j]) {
          matched = false;
          break;
        }
      }
      if (matched) {
        matches.push({ offset: cursor + i, length: pattern.length });
        if (matches.length >= maxMatches) {
          truncated = true;
          return {
            matches,
            truncated,
            searchedBytes: cursor + i + pattern.length,
          };
        }
      }
    }

    if (sliceEnd >= scanLimit) {
      break;
    }

    // Overlap by (pattern.length - 1) bytes so matches crossing chunk boundaries are caught once
    cursor = sliceEnd - (pattern.length - 1);
    chunksRead++;

    // Yield periodically to keep browser UI responsive and cancellation prompt
    if (chunksRead % 4 === 0 && typeof setTimeout === "function") {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  if (file.size > scanLimit) {
    truncated = true;
  }

  return {
    matches,
    truncated,
    searchedBytes: scanLimit,
  };
}
