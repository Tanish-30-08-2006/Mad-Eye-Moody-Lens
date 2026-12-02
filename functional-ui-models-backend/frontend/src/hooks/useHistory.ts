import { useCallback, useState } from "react";
import type { AnalysisResult } from "../api/client";
import type { ExternalAnalysisResult } from "../services/externalProvider";
import {
  createExternalHistoryEntry,
  type HistoryEntry,
  normalizeHistoryEntry,
} from "../services/historyEntries";

export { createExternalHistoryEntry, normalizeHistoryEntry };
export type { HistoryEntry };

const KEY = "mml-history";
const MAX = 20;

function read(): HistoryEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.map(normalizeHistoryEntry).filter((x): x is HistoryEntry => x !== null);
  } catch {
    return [];
  }
}

function write(entries: HistoryEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    /* storage unavailable: history is optional */
  }
}

/** Sprint 2+ history lives in the browser only — no media bytes or API keys are stored. */
export function useHistory() {
  const [entries, setEntries] = useState<HistoryEntry[]>(read);

  const add = useCallback((result: AnalysisResult, fileName: string) => {
    setEntries((prev) => {
      const next = [{ kind: "native" as const, fileName, at: new Date().toISOString(), result }, ...prev].slice(0, MAX);
      write(next);
      return next;
    });
  }, []);

  const addExternal = useCallback((externalResult: ExternalAnalysisResult, fileName: string) => {
    const entry = createExternalHistoryEntry(externalResult, fileName);
    setEntries((prev) => {
      const next = [entry, ...prev].slice(0, MAX);
      write(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    write([]);
    setEntries([]);
  }, []);

  return { entries, add, addExternal, clear };
}
