import assert from "node:assert/strict";
import { test } from "node:test";
import { PIPELINE_VERSION } from "../shared/run.js";
import { toRunResult } from "./run-result.js";
import { emptyUsage } from "./run-agent.js";
import { TUESDAY_WINDOW } from "./test-helpers.js";

test("toRunResult copies the public fields of a run and nothing else", () => {
  const full = {
    window: TUESDAY_WINDOW,
    events: [],
    usage: { ...emptyUsage(), costUsd: 0.23 },
    transcript: [{ step: "researcher", text: "raw page text" }],
  };
  const log = [{ type: "done", events: 0, ms: 1200 }] as const;
  const run = toRunResult(full, [...log], 90);
  assert.deepEqual(run, {
    version: PIPELINE_VERSION,
    startedAt: TUESDAY_WINDOW.nowLocal,
    from: "2026-12-01",
    to: "2026-12-06",
    events: [],
    log,
    seconds: 90,
    costUsd: 0.23,
  });
  assert.ok(!JSON.stringify(run).includes("raw page text"));
});
