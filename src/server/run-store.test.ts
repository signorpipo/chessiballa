import assert from "node:assert/strict";
import { test } from "node:test";
import type { CachedRun, RunLock } from "../shared/cached-run.js";
import type { LoggedProgress } from "../shared/progress.js";
import {
  createBlobStore,
  createMemoryStore,
  type BlobSdk,
  type RunStore,
} from "./run-store.js";

const SAVED: CachedRun = {
  cycleId: "2026-12-03",
  createdAt: "2026-12-04T10:02:00.000Z",
  pagesRead: 12,
  run: {
    version: 1,
    startedAt: "2026-12-04T11:00",
    from: "2026-12-04",
    to: "2026-12-13",
    events: [],
    log: [{ type: "done", events: 0, ms: 90000 }],
    seconds: 90,
    costUsd: 0.2,
  },
};

const LOCK: RunLock = {
  startedAt: "2026-12-04T10:00:00.000Z",
  log: [{ type: "stage", role: "researcher", ms: 10 }],
};

// A fake of the three SDK calls: files in a map, and a record of the options used.
function fakeSdk() {
  const files = new Map<string, string>();
  const calls: { op: string; key: string; options?: unknown }[] = [];
  const sdk = {
    put: async (key: string, body: string, options: unknown) => {
      calls.push({ op: "put", key, options });
      files.set(key, body);
      return {};
    },
    get: async (key: string, options: unknown) => {
      calls.push({ op: "get", key, options });
      const text = files.get(key);
      if (text === undefined) return null;
      return {
        statusCode: 200,
        stream: new Response(text).body,
      };
    },
    del: async (key: string) => {
      calls.push({ op: "del", key });
      files.delete(key);
    },
  };
  return { sdk: sdk as unknown as BlobSdk, files, calls };
}

// The same behaviour is expected from both stores.
const stores: [string, () => RunStore][] = [
  ["memory", createMemoryStore],
  ["blob", () => createBlobStore(fakeSdk().sdk)],
];

for (const [name, make] of stores) {
  test(`${name} store: a saved run comes back, in its own version and cycle only`, async () => {
    const store = make();
    assert.equal(await store.getRun(1, "2026-12-03"), null);
    await store.putRun(SAVED);
    assert.deepEqual(await store.getRun(1, "2026-12-03"), SAVED);
    assert.equal(await store.getRun(2, "2026-12-03"), null);
    assert.equal(await store.getRun(1, "2026-12-10"), null);
  });

  test(`${name} store: saving again replaces the run (a forced run)`, async () => {
    const store = make();
    await store.putRun(SAVED);
    await store.putRun({ ...SAVED, pagesRead: 30 });
    assert.equal((await store.getRun(1, "2026-12-03"))?.pagesRead, 30);
  });

  test(`${name} store: the lock can be written, updated and cleared`, async () => {
    const store = make();
    assert.equal(await store.getLock(1, "2026-12-03"), null);
    await store.putLock(1, "2026-12-03", LOCK);
    assert.deepEqual(await store.getLock(1, "2026-12-03"), LOCK);
    const more: LoggedProgress = { type: "stage", role: "reviewer", ms: 99 };
    const later: RunLock = { ...LOCK, log: [...LOCK.log, more] };
    await store.putLock(1, "2026-12-03", later);
    assert.deepEqual(await store.getLock(1, "2026-12-03"), later);
    await store.clearLock(1, "2026-12-03");
    assert.equal(await store.getLock(1, "2026-12-03"), null);
  });

  test(`${name} store: a lock and a run do not mix`, async () => {
    const store = make();
    await store.putLock(1, "2026-12-03", LOCK);
    assert.equal(await store.getRun(1, "2026-12-03"), null);
  });
}

test("blob store: overwrites are allowed and reads skip the CDN cache", async () => {
  const { sdk, calls } = fakeSdk();
  const store = createBlobStore(sdk);
  await store.putLock(1, "2026-12-03", LOCK);
  await store.getLock(1, "2026-12-03");

  const put = calls.find((call) => call.op === "put");
  assert.equal(put?.key, "locks/1/2026-12-03.json");
  assert.deepEqual(put?.options, {
    access: "public",
    contentType: "application/json",
    allowOverwrite: true,
    addRandomSuffix: false,
    cacheControlMaxAge: 60,
  });
  const get = calls.find((call) => call.op === "get");
  assert.deepEqual(get?.options, { access: "public", useCache: false });
});
