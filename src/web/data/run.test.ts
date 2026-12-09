import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createApp } from "../../server/app.js";
import {
  fetchRun,
  isSafeLink,
  loadRun,
  MAX_WAIT_MS,
  parseRunResponse,
  POLL_MS,
} from "./run.js";
import { sampleRun } from "./test-helpers.js";

// The page rejects any answer that does not pass parseRunResponse, so the server's real
// answer must always pass it: if the two drift apart, the page shows only its error line.
describe("the server's answer", () => {
  // A weekday, a Saturday night, late Sunday and just after midnight (fixed clocks).
  const moments = [
    "2026-12-09T10:00:00Z",
    "2026-12-12T22:00:00Z",
    "2026-12-13T22:30:00Z",
    "2026-12-10T01:00:00Z",
  ];
  for (const moment of moments) {
    it(`passes the page's check at ${moment}`, async () => {
      // No store: the sample, as a fallback.
      const app = createApp({
        clock: () => new Date(moment),
        store: null,
        runPipeline: () => Promise.reject(new Error("no real run in tests")),
        env: () => ({}),
        waitUntil: () => {},
      });
      const response = await app.request("/api/run");
      const json: unknown = await response.json();
      assert.doesNotThrow(() => parseRunResponse(json));
    });
  }
});

describe("parseRunResponse", () => {
  it("accepts a ready run", () => {
    const json = { status: "ready", source: "sample", run: sampleRun() };
    assert.deepEqual(parseRunResponse(json), json);
  });

  it("accepts a fallback with its reason", () => {
    const json = {
      status: "ready",
      source: "previous",
      fallbackReason: "budget",
      run: sampleRun(),
    };
    assert.deepEqual(parseRunResponse(json), json);
  });

  it("accepts a request for confirmation", () => {
    const json = { status: "needsConfirmation" };
    assert.deepEqual(parseRunResponse(json), json);
  });

  it("accepts a run still going on", () => {
    const json = { status: "running", startedAt: "2026-12-11T21:00", log: [] };
    assert.deepEqual(parseRunResponse(json), json);
  });

  it("throws on anything else", () => {
    const bad = [
      null,
      "oops",
      42,
      {},
      { status: "ready" },
      { status: "ready", source: "sample", run: { events: "none" } },
      { status: "ready", source: "elsewhere", run: sampleRun() },
      {
        status: "ready",
        source: "previous",
        fallbackReason: "x",
        run: sampleRun(),
      },
      {
        status: "ready",
        source: "sample",
        run: { ...sampleRun(), costUsd: "1" },
      },
      { status: "running", log: [] },
    ];
    for (const json of bad)
      assert.throws(() => parseRunResponse(json), JSON.stringify(json));
  });
});

describe("fetchRun", () => {
  const answer = (body: unknown, status = 200) =>
    (async () => Response.json(body, { status })) as typeof fetch;

  it("returns the checked answer of /api/run", async () => {
    const json = { status: "ready", source: "cache", run: sampleRun() };
    assert.deepEqual(await fetchRun(answer(json)), json);
  });

  it("throws on an HTTP error", async () => {
    await assert.rejects(fetchRun(answer({}, 500)), /HTTP 500/);
  });
});

describe("loadRun", () => {
  const ready = { status: "ready", source: "cache", run: sampleRun() };
  const running = { status: "running", startedAt: "2026-12-11T20:00", log: [] };
  const asks = { status: "needsConfirmation" };

  /** A fake server answering GETs from a list (the last one repeats) and POSTs once. */
  function server(gets: unknown[], post: unknown = running) {
    const calls: string[] = [];
    const fetchFn = (async (_url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push(method);
      if (method === "POST") {
        assert.equal(init?.body, JSON.stringify({ confirm: true }));
        return Response.json(post);
      }
      return Response.json(gets.length > 1 ? gets.shift() : gets[0]);
    }) as typeof fetch;
    return { fetchFn, calls };
  }
  const noSleep = async () => {};

  it("returns a saved run at once, without asking", async () => {
    const { fetchFn, calls } = server([ready]);
    const outcome = await loadRun({
      fetchFn,
      sleep: noSleep,
      confirm: () => assert.fail("no question expected"),
    });
    assert.deepEqual(outcome, ready);
    assert.deepEqual(calls, ["GET"]);
  });

  it("asks before a real run, then waits for it", async () => {
    const { fetchFn, calls } = server([asks, running, running, ready]);
    const seen: unknown[] = [];
    const outcome = await loadRun({
      fetchFn,
      sleep: noSleep,
      confirm: () => true,
      onRunning: (response) => seen.push(response),
    });
    assert.deepEqual(outcome, ready);
    assert.deepEqual(calls, ["GET", "POST", "GET", "GET", "GET"]);
    assert.equal(seen.length, 3);
  });

  it("starts nothing when the owner says no", async () => {
    const { fetchFn, calls } = server([asks]);
    const outcome = await loadRun({
      fetchFn,
      sleep: noSleep,
      confirm: () => false,
    });
    assert.deepEqual(outcome, { status: "declined" });
    assert.deepEqual(calls, ["GET"]);
  });

  it("waits for someone else's run without asking", async () => {
    const { fetchFn, calls } = server([running, ready]);
    const outcome = await loadRun({
      fetchFn,
      sleep: noSleep,
      confirm: () => assert.fail("no question expected"),
    });
    assert.deepEqual(outcome, ready);
    assert.deepEqual(calls, ["GET", "GET"]);
  });

  it("a run that ends with nothing saved has failed", async () => {
    const { fetchFn } = server([asks, running, asks]);
    const outcome = await loadRun({
      fetchFn,
      sleep: noSleep,
      confirm: () => true,
    });
    assert.deepEqual(outcome, { status: "failed" });
  });

  it("stops waiting after the longest a run can take", async () => {
    const { fetchFn, calls } = server([running]);
    let slept = 0;
    const outcome = await loadRun({
      fetchFn,
      sleep: async (ms) => {
        slept += ms;
      },
      confirm: () => true,
    });
    assert.deepEqual(outcome, { status: "failed" });
    assert.equal(slept, MAX_WAIT_MS);
    assert.equal(calls.length, MAX_WAIT_MS / POLL_MS + 1);
  });
});

describe("isSafeLink", () => {
  it("accepts https only", () => {
    assert.equal(isSafeLink("https://example.com"), true);
    assert.equal(isSafeLink("http://example.com"), false);
    assert.equal(isSafeLink("javascript:alert(1)"), false);
    assert.equal(isSafeLink("not a url"), false);
    assert.equal(isSafeLink(null), false);
  });
});
