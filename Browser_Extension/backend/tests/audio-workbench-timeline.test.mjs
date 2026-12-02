import assert from "node:assert/strict";
import { test } from "node:test";
import { audioSelection, formatAudioTime, inspectAudioSelection, positionInRange, sampleAtPointer } from "../../frontend/audio/audio-timeline.mjs";

test("selection sorts, rounds and clips either endpoint", () => {
  assert.deepEqual(audioSelection(17.5, -10, 100), { start: 0, end: 18 });
  assert.deepEqual(audioSelection(500, 9, 100), { start: 9, end: 100 });
  assert.equal(audioSelection(32.1, 32.4, 100), null);
  assert.equal(audioSelection(101, 105, 100), null);
  assert.equal(formatAudioTime(960000 - 1), "1:00.000");
});

test("time coordinates preserve selection at different zoom levels and panel sizes", () => {
  const range = { start: 48001, end: 112010 };
  for (const width of [280, 390.5, 1200]) {
    const sourceSample = 66709;
    const fraction = positionInRange(sourceSample, range);
    assert.equal(sampleAtPointer(80 + width * fraction, { left: 80, width }, range), sourceSample);
    assert.equal(sampleAtPointer(75, { left: 80, width }, range), range.start);
    assert.equal(sampleAtPointer(2000, { left: 80, width }, range), range.end);
  }
});

test("passage statistics use only intersection and count union coverage once", () => {
  const selection = { start: 10, end: 50 };
  const windows = [
    { start: 1, end: 10, score: 0.99 },
    { start: 0, end: 15, score: 0.25 },
    { start: 14, end: 20, score: 0.8 },
    { start: 39, end: 51, score: 0.35 },
    { start: 50, end: 51, score: 0.99 },
  ];
  assert.deepEqual(inspectAudioSelection(selection, windows), { count: 3, peak: 0.8, coverage: 21 / 40 });
  assert.deepEqual(inspectAudioSelection(selection, []), { count: 0, peak: null, coverage: 0 });
});
