import type { MediaType } from "../api/client";
import { MEDIA } from "../config/models";

/** The service worker holds a shared file in memory until its destination tab takes it. */
export type ShareOutcome = { file: File } | { error: string } | null;

const MESSAGES: Record<string, string> = {
  "too-large": "That file is larger than any upload the server accepts (100 MB for video).",
  none: "Nothing that can be analysed was shared. Share a photo, a voice note or a video.",
  error: "The shared file couldn't be read. Try sharing it again, or choose it here.",
  unsupported: "Sharing works once the app has been opened in this browser. Choose the file here instead.",
};

/** Which tab a file belongs to: its MIME type first, then its extension (shared files may lack a type). */
export function kindOf(file: File): MediaType | null {
  const major = file.type.split("/")[0];
  if (major === "image" || major === "audio" || major === "video") return major;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return (Object.keys(MEDIA) as MediaType[]).find((k) => MEDIA[k].extensions.includes(ext)) ?? null;
}

/** Read and clear "?shared=" from the address bar; returns the shared file or a plain-language error. */
export async function takeShared(location: Location = window.location): Promise<ShareOutcome> {
  const params = new URLSearchParams(location.search);
  const state = params.get("shared");
  if (state === null) return null;
  params.delete("shared");
  const qs = params.toString();
  window.history.replaceState(null, "", `${location.pathname}${qs ? `?${qs}` : ""}${location.hash}`);
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(state)) return { error: MESSAGES[state] ?? MESSAGES.error };
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return { error: MESSAGES.error };
  return new Promise<ShareOutcome>((resolve) => {
    const channel = new MessageChannel();
    const finish = (file?: File) => {
      clearTimeout(timeout);
      channel.port1.close();
      resolve(file ? { file } : { error: MESSAGES.error });
    };
    const timeout = setTimeout(finish, 5000);
    channel.port1.onmessage = (event) => finish(event.data instanceof File ? event.data : undefined);
    try {
      worker.postMessage({ type: "take-share", ticket: state }, [channel.port2]);
    } catch {
      finish();
    }
  });
}

/** Production builds only: a dev server's modules change on every save and must never be cached. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("service worker not registered", e));
  });
}
