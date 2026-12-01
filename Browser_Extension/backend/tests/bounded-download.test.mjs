import test from "node:test";
import assert from "node:assert/strict";
import { installChromeMock } from "./chrome-mock.mjs";

installChromeMock();
const {
  readBoundedStreamToBlob,
  loadImageBlob,
  fetchPublicVideo,
} = await import("../background.js");

function makeReadableStream(chunks) {
  let index = 0;
  return new ReadableStream({
    pull(controller) {
      if (index < chunks.length) {
        controller.enqueue(chunks[index++]);
      } else {
        controller.close();
      }
    }
  });
}

test("readBoundedStreamToBlob: rejects early when declared Content-Length exceeds limit", async () => {
  const headers = new Headers({ "content-length": "1000", "content-type": "image/png" });
  const response = new Response("dummy", { headers });
  await assert.rejects(
    readBoundedStreamToBlob(response, 500, "Exceeded limit"),
    /Exceeded limit/
  );
});

test("readBoundedStreamToBlob: streams chunks and succeeds when total bytes are within limit", async () => {
  const chunk1 = new Uint8Array([1, 2, 3, 4]);
  const chunk2 = new Uint8Array([5, 6, 7, 8]);
  const stream = makeReadableStream([chunk1, chunk2]);
  const response = new Response(stream, { headers: { "content-type": "image/png" } });

  const blob = await readBoundedStreamToBlob(response, 100, "Exceeded limit", "image/png");
  assert.equal(blob.size, 8);
  assert.equal(blob.type, "image/png");
});

test("readBoundedStreamToBlob: stops immediately and cancels stream when chunks exceed limit midway", async () => {
  let canceled = false;
  const chunk1 = new Uint8Array(400);
  const chunk2 = new Uint8Array(400); // 400 + 400 = 800 > 500
  let index = 0;
  const chunks = [chunk1, chunk2];
  const stream = new ReadableStream({
    pull(controller) {
      if (index < chunks.length) controller.enqueue(chunks[index++]);
      else controller.close();
    },
    cancel() {
      canceled = true;
    }
  });

  const response = new Response(stream, { headers: { "content-type": "application/octet-stream" } });
  await assert.rejects(
    readBoundedStreamToBlob(response, 500, "Limit exceeded"),
    /Limit exceeded/
  );
  assert.equal(canceled, true, "Stream should have been canceled upon exceeding limit");
});

test("readBoundedStreamToBlob: rejects empty responses", async () => {
  const stream = makeReadableStream([]);
  const response = new Response(stream, { headers: { "content-type": "image/png" } });
  await assert.rejects(
    readBoundedStreamToBlob(response, 1000, "Limit exceeded"),
    /empty response/
  );
});

test("loadImageBlob and fetchPublicVideo: block private hosts and enforce redirect: error before HTTP status checks", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });

  // 1. Private/loopback URLs must be rejected before calling fetch
  let fetchCalled = false;
  globalThis.fetch = async () => { fetchCalled = true; return new Response("ok"); };
  for (const privateUrl of [
    "http://127.0.0.1:8080/secret.jpg",
    "http://192.168.1.50/cam.mp4",
    "http://169.254.169.254/latest/meta-data",
    "http://localhost/video.mp4",
    "http://[::1]/img.png"
  ]) {
    await assert.rejects(loadImageBlob(privateUrl), /public HTTP/i);
    await assert.rejects(fetchPublicVideo(privateUrl), /public HTTP/i);
  }
  assert.equal(fetchCalled, false);

  // 2. fetch() must be invoked with redirect: "error" so redirects never touch internal destinations
  const seenRedirects = [];
  globalThis.fetch = async (_url, init) => {
    seenRedirects.push(init.redirect);
    throw new TypeError("Failed to fetch: redirect mode is error");
  };
  await assert.rejects(loadImageBlob("https://cdn.example.com/photo.jpg"), /redirect/i);
  await assert.rejects(fetchPublicVideo("https://cdn.example.com/clip.mp4"), /redirect/i);
  assert.deepEqual(seenRedirects, ["error", "error"]);

  // 3. If a response ever reports redirected or a private response.url with HTTP 401/500, reject redirect BEFORE status error
  globalThis.fetch = async () => {
    const resp = new Response("Unauthorized", { status: 401, headers: { "content-type": "text/plain" } });
    Object.defineProperty(resp, "url", { value: "http://127.0.0.1:9000/internal" });
    Object.defineProperty(resp, "redirected", { value: true });
    return resp;
  };
  await assert.rejects(loadImageBlob("https://cdn.example.com/photo.jpg"), /redirected to a private/i);
  await assert.rejects(fetchPublicVideo("https://cdn.example.com/clip.mp4"), /redirected to a private/i);
});
