import { createExternalHistoryEntry } from "../services/historyEntries";
import type { ExternalAnalysisResult } from "../services/externalProvider";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalysisResult } from "../api/client";
import { makeThumbnail } from "../lib/history";
import {
  type HistoryEntry,
  type HistoryStore,
  migrateLegacy,
  newId,
  openStore,
  removeLegacy,
  trim,
} from "../lib/historyStore";
import { downloadText, sha256Hex } from "../lib/report";

export type { HistoryEntry } from "../lib/historyStore";

/** Per-browser preference: when on, nothing new is saved to history. */
export const PRIVATE_KEY = "mml-history-private";

function readPrivate(): boolean {
  try {
    return localStorage.getItem(PRIVATE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * F1 history, kept in this browser only (IndexedDB; see lib/historyStore.ts). No media is
 * stored anywhere: an entry is the result, a locally drawn thumbnail and the file's SHA-256.
 */
export function useHistory(open: () => Promise<HistoryStore> = openStore) {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [persistent, setPersistent] = useState(true);
  const [privateMode, setPrivateState] = useState(readPrivate);
  const store = useRef<Promise<HistoryStore> | null>(null);

  if (store.current === null) {
    store.current = open().then(async (s) => {
      await migrateLegacy(s).catch(() => undefined);
      return s;
    });
  }

  const refresh = useCallback(async () => {
    const s = await store.current!;
    setEntries(await s.all());
  }, []);

  useEffect(() => {
    let alive = true;
    store.current!.then(async (s) => {
      if (!alive) return;
      setPersistent(s.persistent);
      const loaded = await s.all();
      if (alive) setEntries(loaded);
    }).catch(() => { if (alive) setStorageError("History could not be read in this browser."); });
    return () => {
      alive = false;
    };
  }, []);

  const generation = useRef(0);
  const privateRef = useRef(privateMode);
  const [storageError, setStorageError] = useState("");
  const save = useCallback(async (entry: HistoryEntry, file: File | null) => {
    if (privateRef.current) return;
    const started = generation.current;
    try {
      const [sha256, thumbnail] = file
        ? await Promise.all([sha256Hex(file).catch(() => null), makeThumbnail(file, entry.result?.media_type ?? entry.external?.modality ?? "image")])
        : [null, null];
      const s = await store.current!;
      if (started !== generation.current || privateRef.current) return;
      await s.put({ ...entry, sha256, thumbnail });
      await trim(s);
      await refresh();
      setStorageError("");
    } catch {
      setStorageError("This result could not be saved in this browser.");
    }
  }, [refresh]);

  const add = useCallback(
    async (result: AnalysisResult, fileName: string, file: File | null = null) => {
      await save({ id: newId(), at: new Date().toISOString(), fileName, result }, file);
    }, [save],
  );
  const addExternal = useCallback((external: ExternalAnalysisResult, file: File) =>
    save({ id: newId(), at: external.analyzedAt, fileName: file.name, external: createExternalHistoryEntry(external, file.name).externalResult! }, file), [save]);

  const remove = useCallback(
    async (id: string) => {
      try {
        const s = await store.current!;
        if (!s.persistent && id.startsWith("legacy-")) removeLegacy(id);
        await s.remove(id);
        await refresh();
        setStorageError("");
      } catch {
        setStorageError("This history entry could not be removed.");
      }
    },
    [refresh],
  );

  const clear = useCallback(async () => {
    generation.current++;
    try {
      const s = await store.current!;
      await s.clear();
      await refresh();
      setStorageError("");
      try { removeLegacy(); } catch { /* localStorage may be unavailable */ }
    } catch {
      setStorageError("History could not be cleared in this browser.");
    }
  }, [refresh]);

  const setPrivateMode = useCallback((on: boolean) => {
    if (on) generation.current++;
    privateRef.current = on;
    setPrivateState(on);
    try {
      if (on) localStorage.setItem(PRIVATE_KEY, "1");
      else localStorage.removeItem(PRIVATE_KEY);
    } catch {
      /* the preference just won't survive a reload */
    }
  }, []);

  /** Everything as one JSON file, built here; thumbnails included, files never. */
  const exportAll = useCallback(() => {
    const body = { exported_at: new Date().toISOString(), entries };
    downloadText(`moody-lens-history-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(body, null, 2));
  }, [entries]);

  return { entries, addExternal, storageError, persistent, privateMode, setPrivateMode, add, remove, clear, exportAll };
}
