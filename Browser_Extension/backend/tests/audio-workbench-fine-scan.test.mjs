import assert from "node:assert/strict";
import { test } from "node:test";
import { installChromeMock } from "./chrome-mock.mjs";
import { fineScanWindows, runFineScan } from "../../frontend/audio/audio-fine-scan.mjs";

const { store } = installChromeMock();
const pcm = new Float32Array(12 * 16000).fill(0.25);
const model = "MelodyMachine/Deepfake-audio-detection-V2";
const revision = "fixture-revision";
const selection = { start: 1600, end: 83201 };
const response = (segment = { start: 0, end: 4, fake_probability: 0.75 }, version = revision) => Response.json({
  media_type: "audio", fake_probability: 0.42, model_versions: { [model]: version },
  scores: [{ model, task: "synthetic_speech", fake_probability: 0.42 }],
  segments: segment ? [segment] : [],
});

function reset() {
  store.moodyLensServerUrl = "https://lab.example";
  store.moodyLensApiKey = "fixture-key";
  store.moodyLensUpdatedAt = 10;
  chrome.permissions.contains = async () => true;
}

function scan(options = {}) {
  return runFineScan({
    pcm, selection, model, modelRevision: revision, serverRevision: 10, signal: new AbortController().signal,
    ...options,
  });
}

test("plans complete windows and adds only a necessary end-aligned excerpt", () => {
  assert.deepEqual(fineScanWindows(null, pcm.length), []);
  assert.deepEqual(fineScanWindows({ start: 0, end: 64000 }, pcm.length), [{ start: 0, end: 64000 }]);
  assert.deepEqual(fineScanWindows(selection, pcm.length), [
    { start: 1600, end: 65600 }, { start: 17600, end: 81600 }, { start: 19201, end: 83201 },
  ]);
  for (const length of [191999, 192000]) {
    const windows = fineScanWindows({ start: 0, end: length }, pcm.length);
    assert.equal(windows.length, 9);
    assert.equal(windows.at(-1).end, length);
    assert.ok(windows.every(row => row.end - row.start === 64000));
  }
  for (const bad of [{ start: 0, end: 63999 }, { start: 0, end: 192001 }, { start: -1, end: 80000 },
    { start: 0.5, end: 80000 }, { start: 0, end: Infinity }]) assert.equal(fineScanWindows(bad, pcm.length).length, 0);
});

test("posts the exact PCM slices and preserves the original report and history", async () => {
  reset();
  const progress = [], uploads = [];
  for (const [index, position] of [1600, 17600, 19201].entries()) pcm[position] = (index + 1) / 10;
  store.lastAudioForensicReport = { overall_verdict: "CLEAN_SPEECH", ai_probability: 0.25 };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://lab.example/api/v1/analyze/audio");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers["X-API-Key"], "fixture-key");
    const file = options.body.get("file");
    assert.equal(file.name, "upload.audio");
    assert.equal(file.size, 44 + 64000 * 2);
    const wav = new DataView(await file.arrayBuffer());
    uploads.push(wav.getInt16(44, true));
    return response();
  };
  const result = await scan({ onProgress: snapshot => progress.push(snapshot) });
  assert.deepEqual(uploads, [3276, 6553, 9830]);
  assert.deepEqual(result.windows.map(row => [row.scoreStart, row.scoreEnd, row.score]), [
    [1600, 65600, 0.75], [17600, 81600, 0.75], [19201, 83201, 0.75],
  ]);
  assert.equal(progress[0].windows[0].status, "sending");
  assert.equal(progress.at(-1).status, "finished");
  assert.equal(result.requests, 3);
  assert.deepEqual(store.lastAudioForensicReport, { overall_verdict: "CLEAN_SPEECH", ai_probability: 0.25 });
});

test("a malformed segment fails locally while an explicit chunk score and later success survive", async () => {
  reset();
  const fixtures = [response({ start: 0, end: 3.9, fake_probability: 0.75 }), response(null), response()];
  globalThis.fetch = async () => fixtures.shift();
  const result = await scan();
  assert.deepEqual(result.windows.map(row => row.status), ["failed", "scored", "scored"]);
  assert.equal(result.windows[1].score, 0.42);
  assert.equal(result.windows[1].source, "Excerpt score");
});

test("429 Retry-After is honoured and authentication errors stop without retrying", async () => {
  reset();
  let sent = 0;
  globalThis.fetch = async () => {
    sent++;
    if (sent === 1) return new Response("{}", { status: 429, headers: { "Retry-After": "0" } });
    if (sent === 3) return new Response("{}", { status: 401 });
    return response();
  };
  const recovered = await scan();
  assert.equal(recovered.requests, 3);
  assert.equal(recovered.retries, 1);
  assert.deepEqual(recovered.windows.map(row => row.status), ["scored", "failed", "not requested"]);

  globalThis.fetch = async () => new Response("{}", { status: 429, headers: { "Retry-After": "600" } });
  const blocked = await scan();
  assert.equal(blocked.requests, 1);
  assert.equal(blocked.retries, 0);
  assert.equal(blocked.status, "stopped");
});

test("total transient retries are bounded across windows", async () => {
  reset();
  globalThis.fetch = async () => new Response("{}", { status: 503 });
  const result = await scan();
  assert.equal(result.requests, 5);
  assert.equal(result.retries, 2);
  assert.ok(result.windows.every(row => row.status === "failed"));
});

test("settings, permission or model changes prevent further uploads", async () => {
  reset();
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    if (requests === 2) store.moodyLensApiKey = "new-fixture-key";
    return response();
  };
  const changed = await scan();
  assert.equal(changed.requests, 2);
  assert.deepEqual(changed.windows.map(row => row.status), ["scored", "failed", "not requested"]);

  chrome.permissions.contains = async () => false;
  assert.equal((await scan()).requests, 0);

  reset();
  globalThis.fetch = async () => response(undefined, "different revision");
  const newModel = await scan();
  assert.equal(newModel.requests, 1);
  assert.match(newModel.reason, /different model or revision/);
});

test("cancellation rejects late responses and retains prior scored intervals", async () => {
  reset();
  const controller = new AbortController();
  let sent = 0;
  globalThis.fetch = async (url, { signal }) => {
    sent++;
    if (sent === 2) {
      controller.abort();
      assert.equal(signal.aborted, true);
    }
    return response();
  };
  const cancelled = await scan({ signal: controller.signal });
  assert.equal(cancelled.requests, 2);
  assert.equal(cancelled.status, "cancelled");
  assert.deepEqual(cancelled.windows.map(row => row.status), ["scored", "cancelled", "not requested"]);
  assert.equal((await scan({ signal: controller.signal })).requests, 0);
});
