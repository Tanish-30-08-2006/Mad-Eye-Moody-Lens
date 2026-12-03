import assert from "node:assert/strict";
import { test } from "node:test";

import { analyzeBlob, getServerConfig } from "../providers/moodylens-client.js";
import { installChromeMock } from "./chrome-mock.mjs";

const { store } = installChromeMock();
const { triggerDeepAnalysis } = await import("../audio/audio-manager.js");
const server = "http://localhost:8081";
store.moodyLensServerUrl = `${server}/`;
const pcm = {
  pcm_b64: Buffer.from(new Float32Array(16000).buffer).toString("base64"),
  sample_rate: 16000,
  duration_sec: 1,
};

test("Moody Lens posts image, explicit SSL audio, and automatic audio to their respective endpoints", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({}));

  await analyzeBlob("image", new Blob(["image"], { type: "image/png" }), await getServerConfig());
  await triggerDeepAnalysis({ ...pcm, provider: "moodylens" });
  await triggerDeepAnalysis({ ...pcm, provider: "auto" });

  const requests = fetch.mock.calls.map(({ arguments: [url, { method }] }) => [method, url]);
  assert.deepEqual(requests, [
    ["POST", `${server}/api/v1/analyze/image`],
    ["POST", `${server}/api/v1/analyze/audio/ssl`],
    ["POST", `${server}/api/v1/analyze/audio`],
  ]);
});

test("an explicit SSL request surfaces the server error for an unavailable SSL worker", async t => {
  const error = "SSL audio worker is unavailable.";
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ error }, { status: 503 }));

  await assert.rejects(triggerDeepAnalysis({ ...pcm, provider: "moodylens" }), { message: error, status: 503 });
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(fetch.mock.calls[0].arguments[0], `${server}/api/v1/analyze/audio/ssl`);
});
