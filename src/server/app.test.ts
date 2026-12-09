import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, NIGHT_END_HOUR } from "../agents/dates.js";
import { PipelineError } from "../agents/pipeline.js";
import { emptyUsage } from "../agents/run-agent.js";
import { getCycle, getTimeWindow } from "../agents/time-window.js";
import type { CachedRun, RunLock } from "../shared/cached-run.js";
import type { DanceEvent } from "../shared/event.js";
import type { ProgressEvent } from "../shared/progress.js";
import { PIPELINE_VERSION, type RunResponse } from "../shared/run.js";
import { createApp, type AppOptions } from "./app.js";
import type { PipelineRunner } from "./real-run.js";
import { createMemoryStore, type RunStore } from "./run-store.js";
import { buildSampleRun } from "./sample-run.js";

// Friday 2026-12-11, 21:00 in Rome: the cycle opened on Thursday 2026-12-10.
const NOW = new Date("2026-12-11T20:00:00Z");
const CYCLE = getCycle(NOW).id;
const LAST_CYCLE = addDays(CYCLE, -7);
const ENV = {
  ANTHROPIC_API_KEY: "test-key",
  TOTAL_BUDGET_USD: "3",
  EXPIRES_ON: "2026-12-31",
  RUN_TOKEN_CAP: "800000",
};

const sample = buildSampleRun(NOW);
assert.equal(sample.status, "ready");
const EVENTS: DanceEvent[] = sample.status === "ready" ? sample.run.events : [];

/** A finished run of this cycle, as the cache holds it. */
function cached(cycleId = CYCLE, events = EVENTS): CachedRun {
  return {
    cycleId,
    createdAt: "2026-12-10T09:00:00.000Z",
    pagesRead: 20,
    run: {
      version: PIPELINE_VERSION,
      startedAt: `${cycleId}T10:00`,
      from: cycleId,
      to: addDays(cycleId, 10),
      events,
      log: [{ type: "done", events: events.length, ms: 90_000 }],
      seconds: 90,
      costUsd: 0.2,
    },
  };
}

/** A fake pipeline: reads `pages` pages, finds `events`, costs $0.20. */
function fakePipeline(
  {
    pages = 8,
    events = EVENTS,
    fail = false,
    gate = Promise.resolve(),
  }: {
    pages?: number;
    events?: DanceEvent[];
    fail?: boolean;
    /** The run ends only when this settles. */
    gate?: Promise<void>;
  } = {},
  onCall?: () => void,
): PipelineRunner & { calls: number } {
  const runner = async ({ onProgress, now }: Parameters<PipelineRunner>[0]) => {
    runner.calls += 1;
    onCall?.();
    const usage = { ...emptyUsage(), costUsd: 0.2 };
    onProgress({ type: "stage", role: "researcher" });
    await gate;
    for (let index = 0; index < pages; index++) {
      const url = `https://example.com/${index}`;
      onProgress({ type: "fetch", role: "researcher", url });
      onProgress({ type: "fetch_done", role: "researcher", url, title: null });
    }
    if (fail) {
      onProgress({ type: "error", code: "overloaded", retryable: true });
      throw new PipelineError("overloaded", usage, [], null);
    }
    const done: ProgressEvent = { type: "done", events: events.length };
    onProgress(done);
    // In this fake every night counts as found by the agents.
    const foundNights = events.filter((event) => !event.isPlace).length;
    return { window: getCycle(now).searchWindow, events, foundNights, usage };
  };
  runner.calls = 0;
  return runner;
}

function setup(
  more: Partial<AppOptions> & {
    now?: Date;
    vars?: Record<string, string>;
  } = {},
) {
  const store = createMemoryStore();
  const pending: Promise<unknown>[] = [];
  const pipeline = fakePipeline();
  const options: AppOptions = {
    clock: () => more.now ?? NOW,
    store,
    runPipeline: pipeline,
    env: () => more.vars ?? ENV,
    waitUntil: (promise) => pending.push(promise),
    ...more,
  };
  const app = createApp(options);
  const get = async () => {
    const response = await app.request("/api/run");
    assert.equal(response.headers.get("cache-control"), "no-store");
    return (await response.json()) as RunResponse;
  };
  const post = async (body: unknown = { confirm: true }) => {
    const response = await app.request("/api/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await response.json()) as RunResponse;
  };
  /** Waits for the runs started in the background. */
  const settle = () => Promise.all(pending);
  return {
    store: (options.store ?? store) as RunStore,
    pipeline,
    get,
    post,
    settle,
    pending,
  };
}

/** Why a fallback is shown, if it is one. */
function reasonOf(body: RunResponse) {
  return "fallbackReason" in body ? body.fallbackReason : undefined;
}

function assertInWindow(body: RunResponse) {
  assert.equal(body.status, "ready");
  if (body.status !== "ready") return;
  // The replay's last line counts what the visitor gets, not the whole cycle.
  assert.equal(
    body.run.log.find((entry) => entry.type === "done")?.events,
    body.run.events.length,
  );
  const window = getTimeWindow(NOW);
  const nights = body.run.events.filter((event) => !event.isPlace);
  assert.ok(nights.length > 0);
  assert.ok(nights.length < EVENTS.filter((e) => !e.isPlace).length);
  for (const night of nights) {
    if (night.endsAt) assert.ok(night.endsAt > window.nowLocal, night.id);
    const hour = Number(night.startsAt.slice(11, 13) || 12);
    const day = night.startsAt.slice(0, 10);
    const evening = hour < NIGHT_END_HOUR ? addDays(day, -1) : day;
    assert.ok(evening <= window.endDate, night.id);
  }
}

test("a saved run for this cycle is served, cut to the visitor's window", async () => {
  const { store, get, pipeline } = setup();
  await store.putRun(cached());
  const body = await get();
  assert.equal(body.status === "ready" && body.source, "cache");
  assertInWindow(body);
  assert.equal(pipeline.calls, 0);
});

test("a run going on: the visitor gets its progress", async () => {
  const { store, get } = setup();
  const lock: RunLock = {
    startedAt: "2026-12-11T19:58:00.000Z",
    log: [{ type: "stage", role: "researcher", ms: 10 }],
  };
  await store.putLock(PIPELINE_VERSION, CYCLE, lock);
  assert.deepEqual(await get(), { status: "running", ...lock });
});

test("nothing saved and the guards pass: GET asks for the confirmation and spends nothing", async () => {
  const { get, pipeline, pending } = setup();
  assert.deepEqual(await get(), { status: "needsConfirmation" });
  assert.equal(pipeline.calls, 0);
  assert.equal(pending.length, 0);
});

test("a stale lock belongs to a run that died: it is ignored", async () => {
  const { store, get } = setup();
  await store.putLock(PIPELINE_VERSION, CYCLE, {
    startedAt: "2026-12-11T19:50:00.000Z",
    log: [],
  });
  assert.deepEqual(await get(), { status: "needsConfirmation" });
});

test("POST without the confirmation starts nothing", async () => {
  const { post, pipeline, pending } = setup();
  assert.deepEqual(await post({}), { status: "needsConfirmation" });
  assert.deepEqual(await post({ confirm: "yes" }), {
    status: "needsConfirmation",
  });
  assert.equal(pipeline.calls, 0);
  assert.equal(pending.length, 0);
});

test("POST must be JSON", async () => {
  const app = createApp({
    clock: () => NOW,
    store: createMemoryStore(),
    runPipeline: fakePipeline(),
    env: () => ENV,
    waitUntil: () => assert.fail("no run expected"),
  });
  const response = await app.request("/api/run", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: JSON.stringify({ confirm: true }),
  });
  assert.equal(response.status, 415);
});

test("a confirmed run: lock first, then saved, cost added, lock released", async () => {
  let open = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  const pipeline = fakePipeline({ gate });
  const { store, get, post, settle } = setup({ runPipeline: pipeline });
  const started = await post();
  assert.equal(started.status, "running");
  // The lock is written before the answer, so a second click waits instead of paying.
  assert.ok(await store.getLock(PIPELINE_VERSION, CYCLE));
  assert.equal((await get()).status, "running");

  open();
  await settle();
  assert.equal(pipeline.calls, 1);
  const saved = await store.getRun(PIPELINE_VERSION, CYCLE);
  assert.equal(saved?.pagesRead, 8);
  assert.equal(saved?.run.events.length, EVENTS.length);
  assert.equal(saved?.run.log.at(-1)?.type, "done");
  assert.equal(await store.getLock(PIPELINE_VERSION, CYCLE), null);
  assert.deepEqual(
    { ...(await store.getSpend()), updatedAt: "" },
    { totalUsd: 0.2, runs: 1, updatedAt: "" },
  );

  // The next click gets the saved run, and nothing is paid again.
  const next = await get();
  assert.equal(next.status === "ready" && next.source, "cache");
  assert.equal((await post()).status, "ready");
  await settle();
  assert.equal(pipeline.calls, 1);
});

test("the lock shows the progress while the run goes on", async () => {
  let now = NOW.getTime();
  const store = createMemoryStore();
  const writes: RunLock[] = [];
  const watched: RunStore = {
    ...store,
    putLock: async (version, cycleId, lock) => {
      writes.push(lock);
      await store.putLock(version, cycleId, lock);
    },
  };
  // Each progress line comes 2 s after the one before.
  const pipeline = fakePipeline({ pages: 5 });
  const pending: Promise<unknown>[] = [];
  const app = createApp({
    clock: () => new Date((now += 2000)),
    store: watched,
    runPipeline: pipeline,
    env: () => ENV,
    waitUntil: (promise) => pending.push(promise),
  });
  await app.request("/api/run", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ confirm: true }),
  });
  await Promise.all(pending);
  // The first write is the empty lock; then at most one every 5 s, with a growing log.
  assert.deepEqual(writes[0]?.log, []);
  assert.ok(writes.length > 2 && writes.length < 12, String(writes.length));
  const sizes = writes.map((lock) => lock.log.length);
  assert.deepEqual(
    sizes,
    [...sizes].sort((a, b) => a - b),
  );
  assert.ok(writes.every((lock) => lock.startedAt === writes[0]!.startedAt));
});

test("a failed run is not saved, but its cost counts and the lock is released", async () => {
  const pipeline = fakePipeline({ fail: true });
  const { store, post, settle } = setup({ runPipeline: pipeline });
  await post();
  await settle();
  assert.equal(await store.getRun(PIPELINE_VERSION, CYCLE), null);
  assert.equal(await store.getLock(PIPELINE_VERSION, CYCLE), null);
  assert.equal((await store.getSpend())?.totalUsd, 0.2);
});

test("a run that found no night is saved only if enough pages were read", async () => {
  // The fixed places are there anyway: they do not make a run believable.
  const places = EVENTS.filter((event) => event.isPlace);
  assert.ok(places.length > 0);
  for (const [pages, saved] of [
    [2, false],
    [12, true],
  ] as const) {
    const pipeline = fakePipeline({ pages, events: places });
    const { store, post, settle } = setup({ runPipeline: pipeline });
    await post();
    await settle();
    const run = await store.getRun(PIPELINE_VERSION, CYCLE);
    assert.equal(run !== null, saved, `${pages} pages`);
  }
});

test("budget spent: last cycle's run, with all its nights, labelled as past", async () => {
  const { store, get, post, pipeline } = setup();
  await store.putSpend({ totalUsd: 3, runs: 15, updatedAt: "" });
  await store.putRun(cached(LAST_CYCLE));
  for (const body of [await get(), await post()]) {
    assert.equal(body.status, "ready");
    if (body.status !== "ready") return;
    assert.equal(body.source, "previous");
    assert.equal(reasonOf(body), "budget");
    assert.equal(body.run.events.length, EVENTS.length);
  }
  assert.equal(pipeline.calls, 0);
});

test("key expired and no run last cycle: the sample, labelled", async () => {
  const { get } = setup({ vars: { ...ENV, EXPIRES_ON: "2026-12-10" } });
  const body = await get();
  assert.equal(body.status === "ready" && body.source, "sample");
  assert.equal(reasonOf(body), "expired");
  assertInWindow(body);
});

test("no API key or broken guards: no real run", async () => {
  for (const vars of [
    { ...ENV, ANTHROPIC_API_KEY: "" },
    { ...ENV, RUN_TOKEN_CAP: "" },
  ]) {
    const { post, pipeline } = setup({ vars });
    const body = await post();
    assert.equal(reasonOf(body), "error");
    assert.equal(pipeline.calls, 0);
  }
});

test("no Blob token: the sample, and no real run", async () => {
  const { post, pipeline } = setup({ store: null });
  const body = await post();
  assert.equal(body.status === "ready" && body.source, "sample");
  assert.equal(reasonOf(body), "error");
  assert.equal(pipeline.calls, 0);
});

test("Blob down or a corrupt file: the sample, and no real run", async () => {
  const broken: RunStore = {
    ...createMemoryStore(),
    getRun: async () => {
      throw new SyntaxError("Unexpected token");
    },
  };
  const { get, post, pipeline } = setup({ store: broken });
  for (const body of [await get(), await post()]) {
    assert.equal(body.status === "ready" && body.source, "sample");
    assert.equal(reasonOf(body), "error");
  }
  assert.equal(pipeline.calls, 0);
});

test("the lock cannot be written: no real run", async () => {
  const store: RunStore = {
    ...createMemoryStore(),
    putLock: async () => {
      throw new Error("Blob blocked");
    },
  };
  const { post, pipeline, pending } = setup({ store });
  const body = await post();
  assert.equal(body.status === "ready" && body.source, "sample");
  assert.equal(pipeline.calls, 0);
  assert.equal(pending.length, 0);
});

test("the run is passed the token cap and a time limit", async () => {
  let seen: Parameters<PipelineRunner>[0] | undefined;
  const runner = fakePipeline();
  const spy: PipelineRunner = (options) => {
    seen = options;
    return runner(options);
  };
  const { post, settle } = setup({ runPipeline: spy });
  await post();
  await settle();
  assert.equal(seen?.tokenCap, 800_000);
  assert.ok(seen?.signal instanceof AbortSignal);
});

test("GET /api/events is gone", async () => {
  const app = createApp({
    clock: () => NOW,
    store: null,
    runPipeline: fakePipeline(),
    env: () => ENV,
    waitUntil: () => {},
  });
  const response = await app.request("/api/events");
  assert.equal(response.status, 404);
});
