import assert from "node:assert/strict";
import { test } from "node:test";
import { progressRecorder } from "./progress.js";

test("progressRecorder keeps each event with the time since the start", () => {
  let now = 1_000;
  const { log, record } = progressRecorder(1_000, () => now);
  record({ type: "stage", role: "researcher" });
  now = 3_500;
  const timed = record({ type: "done", events: 2 });
  assert.deepEqual(timed, { type: "done", events: 2, ms: 2_500 });
  assert.deepEqual(log, [
    { type: "stage", role: "researcher", ms: 0 },
    { type: "done", events: 2, ms: 2_500 },
  ]);
});
