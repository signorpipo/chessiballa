import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LOCK_STALE_MS,
  MIN_PAGES_FOR_EMPTY_RUN,
  isLockStale,
  isSavable,
  lockKey,
  pagesReadIn,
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

test("a completed run with nights found by the agents is saved", () => {
  assert.equal(
    isSavable(run([DONE], 3), { pagesRead: 0, foundNights: 1 }),
    true,
  );
});

test("a run that failed or never finished is not saved", () => {
  const error: LoggedProgress = {
    type: "error",
    code: "timeout",
    retryable: true,
    ms: 1,
  };
  const counts = { pagesRead: 20, foundNights: 3 };
  assert.equal(isSavable(run([error], 3), counts), false);
  assert.equal(isSavable(run([DONE, error], 3), counts), false);
  assert.equal(isSavable(run([], 3), counts), false);
});

test("a run where the agents found no night is saved only if enough pages were read", () => {
  // The cards are there anyway (fixed places, usual weekly nights): they do not count.
  const few = { pagesRead: MIN_PAGES_FOR_EMPTY_RUN - 1, foundNights: 0 };
  const enough = { pagesRead: MIN_PAGES_FOR_EMPTY_RUN, foundNights: 0 };
  assert.equal(isSavable(run([DONE], 20), few), false);
  assert.equal(isSavable(run([DONE], 20), enough), true);
});

test("pages read are the fetches that came back, by our code or by web_fetch", () => {
  const log: LoggedProgress[] = [
    { type: "fetch", role: "researcher", url: "https://a.it", ms: 1 },
    {
      type: "fetch_done",
      role: "researcher",
      url: "https://a.it",
      title: null,
      ms: 2,
    },
    { type: "fetch", role: "researcher", url: "https://b.it", ms: 3 },
    {
      type: "tool_error",
      role: "researcher",
      tool: "web_fetch",
      target: "https://b.it",
      errorCode: "url_not_accessible",
      ms: 4,
    },
    {
      type: "fetch_done",
      role: "reviewer",
      url: "https://c.it",
      title: "C",
      ms: 5,
    },
  ];
  assert.equal(pagesReadIn(log), 2);
});
