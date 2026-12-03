/*
 * F5 service worker (docs/features/06-frontend.md): installable app shell, offline page, and the
 * Web Share Target ("Share → Mad-Eye Moody Lens" from the gallery or a chat app on Android).
 *
 * Rules, each for a reason:
 *  - /api/* is never touched: results are per-user and must be fresh; nothing the server says is cached.
 *  - Hashed /assets/* are cache-first (immutable by name); pages are network-first with the cached
 *    offline page as a fallback.
 *  - Shared files stay in worker memory only. A one-time ticket hands each file to its tab.
 *    Expiry, worker termination or consumption releases it. The user chooses whether to upload.
 * Plain JS, no build step, no dependencies, so it can't drift from what is deployed.
 */
const SHELL_CACHE = "mml-shell-v1";
const pendingShares = new Map();
const SHARE_LIFETIME_MS = 60_000;
const MAX_SHARE_BYTES = 100 * 1024 * 1024;
const SHELL = ["/", "/offline.html", "/site.webmanifest", "/android-chrome-192x192.png", "/android-chrome-512x512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("mml-shell-") && k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Absolute: relative redirect targets aren't resolved the same way by every runtime.
const back = (state) => Response.redirect(new URL(`/?shared=${state}#analyse`, self.location.origin).href, 303);

async function handleShare(request) {
  try {
    const form = await request.formData();
    const file = form.getAll("file").find((f) => f && typeof f === "object" && "size" in f);
    if (!file) return back("none");
    if (file.size > MAX_SHARE_BYTES) return back("too-large");
    const ticket = crypto.randomUUID();
    const timeout = setTimeout(() => pendingShares.delete(ticket), SHARE_LIFETIME_MS);
    pendingShares.set(ticket, { file, timeout });
    return back(ticket);
  } catch (_err) {
    return back("error");
  }
}

self.addEventListener("message", (event) => {
  if (event.data?.type !== "take-share" || !event.ports[0]) return;
  const ticket = event.data.ticket;
  const entry = pendingShares.get(ticket);
  if (entry) {
    clearTimeout(entry.timeout);
    pendingShares.delete(ticket);
  }
  event.ports[0].postMessage(entry?.file ?? null);
});

async function networkFirstPage(request) {
  try {
    const response = await fetch(request);
    if (response.ok && new URL(request.url).pathname === "/" && response.headers.get("Content-Type")?.includes("text/html")) {
      const cache = await caches.open(SHELL_CACHE);
      await cache.put("/", response.clone()); // the single-page app: every route is index.html
    }
    return response;
  } catch (_err) {
    return (await (await caches.open(SHELL_CACHE)).match("/offline.html")) || Response.error();
  }
}

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await (await caches.open(SHELL_CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // fonts etc.: the browser's own cache
  if (request.method === "POST" && url.pathname === "/share-target") {
    event.respondWith(handleShare(request));
    return;
  }
  if (request.method !== "GET" || url.pathname.startsWith("/api/")) return; // never cache the API
  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request));
  }
});
