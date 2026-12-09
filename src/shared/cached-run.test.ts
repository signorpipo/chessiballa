import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LOCK_STALE_MS,
  MIN_PAGES_FOR_EMPTY_RUN,
  isLockStale,
  isSavable,
  lockKey,
  runKey,
} from "./cached-run.js";
import type { LoggedProgress } from "./progress.js";
import type { RunResult } from "./run.js";

const DONE: LoggedProgress = { type: "done", events: 0, ms: 90000 };

function run(log: LoggedProgress[], eventCount: number): RunResult {
  return {
    version: 1,
    startedAt: "2026-12-04T10:00",
    from: "2026-12-04",
    to: "2026-12-13",
    // The shape of an event does not matter to these rules.
    events: Array.from({ length: eventCount }, () => ({})) as never,
    log,
    seconds: 90,
    costUsd: 0.2,
  };
}

test("the key is the version and the cycle, nothing else", () => {
  assert.equal(runKey(1, "2026-12-03"), "runs/1/2026-12-03.json");
  assert.equal(lockKey(1, "2026-12-03"), "locks/1/2026-12-03.json");

  // A deploy, a commit, a branch or an environment must never change it.
  const before = runKey(1, "2026-12-03");
  const names = [
    "VERCEL_ENV",
    "VERCEL_DEPLOYMENT_ID",
    "VERCEL_GIT_COMMIT_SHA",
    "VERCEL_GIT_COMMIT_REF",
  ];
  const saved = names.map((name) => process.env[name]);
  try {
    for (const name of names) process.env[name] = `other-${name}`;
    assert.equal(runKey(1, "2026-12-03"), before);
  } finally {
    names.forEach((name, i) => {
      if (saved[i] === undefined) delete process.env[name];
      else process.env[name] = saved[i];
    });
  }
});

test("another pipeline version or cycle is another file", () => {
  assert.notEqual(runKey(1, "2026-12-03"), runKey(2, "2026-12-03"));
  assert.notEqual(runKey(1, "2026-12-03"), runKey(1, "2026-12-10"));
});

test("a lock is stale once the function that held it must have stopped", () => {
  const started = new Date("2026-12-04T10:00:00Z");
  const lock = { startedAt: started.toISOString(), log: [] };
  const at = (ms: number) => new Date(started.getTime() + ms);
  assert.equal(isLockStale(lock, at(60_000)), false);
  assert.equal(isLockStale(lock, at(LOCK_STALE_MS)), false);
  assert.equal(isLockStale(lock, at(LOCK_STALE_MS + 1)), true);
});

test("a completed run with events is saved", () => {
  assert.equal(isSavable(run([DONE], 3), 0), true);
});

test("a run that failed or never finished is not saved", () => {
  const error: LoggedProgress = {
    type: "error",
    code: "timeout",
    retryable: true,
    ms: 1,
  };
  assert.equal(isSavable(run([error], 3), 20), false);
  assert.equal(isSavable(run([DONE, error], 3), 20), false);
  assert.equal(isSavable(run([], 3), 20), false);
});

test("a run with no events is saved only if enough pages were read", () => {
  assert.equal(isSavable(run([DONE], 0), MIN_PAGES_FOR_EMPTY_RUN - 1), false);
  assert.equal(isSavable(run([DONE], 0), MIN_PAGES_FOR_EMPTY_RUN), true);
});
