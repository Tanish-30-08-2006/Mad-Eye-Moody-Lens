import test from "node:test";
import assert from "node:assert/strict";
import { installChromeMock } from "./chrome-mock.mjs";

installChromeMock();
const { readBoundedStreamToBlob } = await import("../background.js");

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
