import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createApp } from "../../server/app.js";
import { fetchRun, isSafeLink, parseRunResponse } from "./run.js";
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
      const app = createApp(() => new Date(moment));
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

describe("isSafeLink", () => {
  it("accepts https only", () => {
    assert.equal(isSafeLink("https://example.com"), true);
    assert.equal(isSafeLink("http://example.com"), false);
    assert.equal(isSafeLink("javascript:alert(1)"), false);
    assert.equal(isSafeLink("not a url"), false);
    assert.equal(isSafeLink(null), false);
  });
});
