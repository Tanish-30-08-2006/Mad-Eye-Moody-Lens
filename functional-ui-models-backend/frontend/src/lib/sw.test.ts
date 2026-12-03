// @vitest-environment node
// Node environment: Node's Request/FormData/File must come from one realm, or multipart parsing
// fails inside undici (jsdom supplies its own File). The worker runs in no DOM anyway.
import { beforeEach, describe, expect, it, vi } from "vitest";
import manifestText from "../../public/site.webmanifest?raw";
import swSource from "../../public/sw.js?raw";
import { MEDIA } from "../config/models";

// The icons the manifest lists must exist in public/ (keys are paths relative to this file).
const ICONS = Object.keys(import.meta.glob("../../public/*.png")).map((k) => k.replace("../../public", ""));

/** In-memory Cache Storage (Node has none). */
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    const key = (r: RequestInfo | URL) => new URL(typeof r === "string" ? r : r instanceof URL ? r.href : r.url, "http://app.test").pathname;
    return {
      put: async (r: RequestInfo, res: Response) => void m.set(key(r), res),
      match: async (r: RequestInfo) => m.get(key(r))?.clone(),
      delete: async (r: RequestInfo) => m.delete(key(r)),
      addAll: async (urls: string[]) => urls.forEach((u) => m.set(key(u), new Response(`cached ${u}`))),
    };
  };
  return {
    stores,
    api: {
      open,
      keys: async () => [...stores.keys()],
      delete: async (n: string) => stores.delete(n),
      match: async (r: RequestInfo) => {
        for (const name of stores.keys()) {
          const hit = await (await open(name)).match(r);
          if (hit) return hit;
        }
        return undefined;
      },
    },
  };
}

// ------------------------------------------------------------------ the service worker itself
type Handler = (event: Record<string, unknown>) => void;

async function loadServiceWorker() {
  const caches = fakeCaches();
  const handlers: Record<string, Handler> = {};
  const scope = {
    location: new URL("http://app.test/"),
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined) },
  };
  new Function("self", "caches", "fetch", "Response", swSource)(scope, caches.api, (...a: unknown[]) => fetchMock(...a), Response);
  return { handlers, caches };
}

let fetchMock: (...a: unknown[]) => Promise<Response>;

/** A real multipart body (jsdom's FormData belongs to another realm than Node's Request). */
function multipartRequest(parts: { name: string; filename?: string; type?: string; value: string }[]): Request {
  const boundary = "----mmltest";
  const body = parts
    .map((p) =>
      [
        `--${boundary}`,
        `Content-Disposition: form-data; name="${p.name}"${p.filename ? `; filename="${p.filename}"` : ""}`,
        ...(p.type ? [`Content-Type: ${p.type}`] : []),
        "",
        p.value,
      ].join("\r\n"),
    )
    .concat(`--${boundary}--`, "")
    .join("\r\n");
  return new Request("http://app.test/share-target", {
    method: "POST",
    headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body,
  });
}

async function dispatch(handler: Handler, request: Request & { mode?: string }) {
  let responded = null as Promise<Response> | null;
  handler({ request, respondWith: (p: Promise<Response>) => (responded = p), waitUntil: () => undefined });
  return responded ? await responded : null;
}

describe("service worker", () => {
  beforeEach(() => {
    fetchMock = vi.fn(async () => new Response("network"));
  });

  it("keeps unrelated caches when removing old app shells", async () => {
    const { handlers, caches } = await loadServiceWorker();
    await caches.api.open("mml-shell-obsolete");
    await caches.api.open("other-app");
    let activation!: Promise<unknown>;
    handlers.activate({ waitUntil: (p: Promise<unknown>) => { activation = p; } });
    await activation;
    expect(await caches.api.keys()).toEqual(["other-app"]);
  });

  it("never touches the API", async () => {
    const { handlers } = await loadServiceWorker();
    expect(await dispatch(handlers.fetch, new Request("http://app.test/api/v1/analyses/abc"))).toBeNull();
    expect(await dispatch(handlers.fetch, new Request("http://app.test/api/v1/analyze/image", { method: "POST", body: "x" }))).toBeNull();
    expect(await dispatch(handlers.fetch, new Request("https://fonts.googleapis.com/css2"))).toBeNull();
  });

  it("hands concurrent shares to their own tabs once without writing media to disk", async () => {
    const { handlers, caches } = await loadServiceWorker();
    const share = async (name: string) => {
      const response = (await dispatch(handlers.fetch, multipartRequest([
        { name: "file", filename: name, type: "video/mp4", value: name },
      ])))!;
      expect(response.status).toBe(303);
      return new URL(response.headers.get("Location")!).searchParams.get("shared");
    };
    const take = (ticket: string | null): File | null => {
      const postMessage = vi.fn();
      handlers.message({ data: { type: "take-share", ticket }, ports: [{ postMessage }] });
      return postMessage.mock.calls[0][0];
    };
    const [a, b] = await Promise.all([share("one.mp4"), share("two.mp4")]);
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(a).not.toBe(b);
    expect(await take(b)!.text()).toBe("two.mp4");
    expect(take(a)!.name).toBe("one.mp4");
    expect(take(a)).toBeNull();
    expect(await caches.api.keys()).toEqual([]);
  });

  it("refuses a share without a file", async () => {
    const { handlers } = await loadServiceWorker();
    const res = (await dispatch(handlers.fetch, multipartRequest([{ name: "text", value: "just a link" }])))!;
    expect(res.headers.get("Location")).toContain("shared=none");
  });

  it("serves the cached offline page when the network is unavailable", async () => {
    const { handlers } = await loadServiceWorker();
    let installed: Promise<unknown> = Promise.resolve();
    handlers.install({ waitUntil: (p: Promise<unknown>) => (installed = p) });
    await installed;
    fetchMock = vi.fn(async () => Promise.reject(new TypeError("offline")));
    const nav = new Request("http://app.test/#/account");
    Object.defineProperty(nav, "mode", { value: "navigate" });
    const res = (await dispatch(handlers.fetch, nav))!;
    expect(await res.text()).toBe("cached /offline.html");
  });
});

describe("manifest", () => {
  const manifest = JSON.parse(manifestText);

  it("accepts every extension the analyser accepts, and its icons exist", () => {
    const accept: string[] = manifest.share_target.params.files[0].accept;
    for (const spec of Object.values(MEDIA)) for (const ext of spec.extensions) expect(accept).toContain(`.${ext}`);
    expect(manifest.share_target).toMatchObject({ action: "/share-target", method: "POST", enctype: "multipart/form-data" });
    for (const icon of manifest.icons) expect(ICONS).toContain(icon.src);
    expect(manifest.theme_color).toBe("#7a1f5c");
    expect(manifest.background_color).toBe("#f4f4f1");
  });
});
