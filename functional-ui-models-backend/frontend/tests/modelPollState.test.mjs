import { test } from "node:test";
import assert from "node:assert/strict";
import { modelPollState } from "../src/hooks/modelPollState.ts";

const model = (key, loaded) => ({ key, loaded, name: key, media_type: "audio" });
test("polls while core models warm, stops with SSL disabled", () => {
  assert.deepEqual(modelPollState([]), { ready: false, poll: true });
  assert.deepEqual(modelPollState([model("image", false)]), { ready: false, poll: true });
  assert.deepEqual(modelPollState([model("image", true), model("audio", true)]), { ready: true, poll: false });
});
test("polls for optional SSL until loaded without blocking core readiness", () => {
  assert.deepEqual(modelPollState([model("audio", true), model("audio_ssl", false)]), { ready: true, poll: true });
  assert.deepEqual(modelPollState([model("audio", true), model("audio_ssl", true)]), { ready: true, poll: false });
});
