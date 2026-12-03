import { normalizeHistoryEntry } from "../services/historyEntries";
import type { ExternalAnalysisResult } from "../services/externalProvider";
import type { AnalysisResult } from "../api/client";

/**
 * F1: where the browser keeps past results (docs/features/06-frontend.md).
 *
 * Nothing here leaves the browser. That keeps the server's 7-day retention honest while
 * the user still has a history. An entry holds the result JSON, a small thumbnail drawn
 * locally, and the file's SHA-256 (to say "same file" when comparing), never the file.
 *
 * Storage is IndexedDB (room for thumbnails; localStorage is ~5 MB and synchronous). Where
 * IndexedDB is unavailable (some private windows block it), a memory store keeps history
 * for this tab only, and `persistent` says so. Sprint 2's localStorage history is moved
 * over once, then removed.
 */

interface EntryMetadata {
  /** Unique per entry (the same analysis can be opened twice). */
  id: string;
  fileName: string;
  /** ISO time the result arrived in this browser. */
  at: string;
  /** Hex SHA-256 of the file, computed locally; null for links or where Web Crypto is missing. */
  sha256?: string | null;
  /** data: URL of a ~96 px JPEG drawn from the user's own file; null for audio. */
  thumbnail?: string | null;
}

export type NativeEntry = EntryMetadata & { result: AnalysisResult; external?: never };
export type HistoryEntry = NativeEntry | (EntryMetadata & { external: ExternalAnalysisResult; result?: never });

export interface HistoryStore {
  readonly persistent: boolean;
  all(): Promise<HistoryEntry[]>;
  put(entry: HistoryEntry): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

export const MAX_ENTRIES = 100;
export const LEGACY_KEY = "mml-history";
const DB_NAME = "mml";
const STORE = "history";

/** Newest first (ties broken by id, so the order is stable); `trim` drops the oldest. */
export const newestFirst = (a: HistoryEntry, b: HistoryEntry) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id);

export class MemoryStore implements HistoryStore {
  readonly persistent = false;
  private entries = new Map<string, HistoryEntry>();

  async all() {
    return [...this.entries.values()].sort(newestFirst);
  }
  async put(entry: HistoryEntry) {
    this.entries.set(entry.id, entry);
  }
  async remove(id: string) {
    this.entries.delete(id);
  }
  async clear() {
    this.entries.clear();
  }
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

class IndexedDbStore implements HistoryStore {
  readonly persistent = true;
  constructor(private db: IDBDatabase) {}

  private store(mode: IDBTransactionMode) {
    return this.db.transaction(STORE, mode).objectStore(STORE);
  }
  async all() {
    const rows = await request(this.store("readonly").getAll());
    return (rows as HistoryEntry[]).sort(newestFirst);
  }
  private write(update: (store: IDBObjectStore) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("History transaction aborted"));
      update(tx.objectStore(STORE));
    });
  }
  put(entry: HistoryEntry) {
    return this.write(store => store.put(entry));
  }
  remove(id: string) {
    return this.write(store => store.delete(id));
  }
  clear() {
    return this.write(store => store.clear());
  }
}

function openIndexedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("blocked"));
  });
}

/** IndexedDB when it works, otherwise memory. Never throws. */
export async function openStore(): Promise<HistoryStore> {
  try {
    if (typeof indexedDB === "undefined") return new MemoryStore();
    return new IndexedDbStore(await openIndexedDb());
  } catch {
    return new MemoryStore();
  }
}

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

function legacyId(index: number, at: string, analysisId: string) {
  return `legacy-${index}-${at}-${analysisId}`;
}

/** A tab using memory still honours explicit deletion of older localStorage records. */
export function removeLegacy(id?: string, storage = globalThis.localStorage) {
  if (!storage) return;
  if (id === undefined) {
    storage.removeItem(LEGACY_KEY);
    return;
  }
  const raw: unknown = JSON.parse(storage.getItem(LEGACY_KEY) ?? "null");
  if (!Array.isArray(raw)) return;
  const index = raw.findIndex((entry, i) => {
    const e = normalizeHistoryEntry(entry);
    return e && legacyId(i, e.at, e.result?.analysis_id ?? e.externalResult?.id ?? "external") === id;
  });
  if (index >= 0) {
    raw[index] = null; // keep stable indices for other migrated entries
    storage.setItem(LEGACY_KEY, JSON.stringify(raw));
  }
}

/** Move Sprint 2's localStorage history into the store once, then delete the old key. */
export async function migrateLegacy(store: HistoryStore, storage?: Storage) {
  let raw: unknown;
  try {
    storage ??= globalThis.localStorage;
    raw = JSON.parse(storage?.getItem(LEGACY_KEY) ?? "null");
  } catch {
    raw = null;
  }
  if (!Array.isArray(raw)) return;
  for (const [index, value] of raw.entries()) {
    const e = normalizeHistoryEntry(value);
    if (!e) continue;
    if (e.externalResult) {
      const ext = e.externalResult;
      if (!["likely_ai", "likely_not_ai", "uncertain", "inconclusive"].includes(ext.verdict)) continue;
      await store.put({ id: legacyId(index, e.at, ext.id ?? "external"), fileName: e.fileName, at: e.at, external: ext });
    } else if (e.result && Array.isArray(e.result.scores) && Array.isArray(e.result.segments) && ["image", "audio", "video"].includes(e.result.media_type) && ["likely_real", "likely_fake", "uncertain"].includes(e.result.verdict)) {
      await store.put({ id: legacyId(index, e.at, e.result.analysis_id), fileName: e.fileName, at: e.at, result: e.result });
    }
  }
  try {
    if (store.persistent) storage?.removeItem(LEGACY_KEY);
  } catch {
    /* storage unavailable: nothing left to clean */
  }
}

/** Drop the oldest entries beyond `max`. */
export async function trim(store: HistoryStore, max = MAX_ENTRIES) {
  const entries = await store.all();
  for (const old of entries.slice(max)) await store.remove(old.id);
}
