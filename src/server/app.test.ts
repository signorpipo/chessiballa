import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, NIGHT_END_HOUR } from "../agents/dates.js";
import { getTimeWindow } from "../agents/time-window.js";
import type { RunResponse } from "../shared/run.js";
import { createApp } from "./app.js";

// Friday 2026-12-11, 21:00 in Rome.
const NOW = new Date("2026-12-11T20:00:00Z");

test("GET /api/run serves the sample run cut to the visitor's window", async () => {
  const response = await createApp(() => NOW).request("/api/run");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = (await response.json()) as RunResponse;
  assert.equal(body.status, "ready");
  if (body.status !== "ready") return;
  assert.equal(body.source, "sample");
  // The replay's last line counts what the visitor gets, not the whole cycle.
  assert.deepEqual(
    body.run.log.filter((entry) => entry.type === "done"),
    [
      {
        type: "done",
        events: body.run.events.length,
        ms: body.run.log.at(-1)!.ms,
      },
    ],
  );

  const window = getTimeWindow(NOW);
  const nights = body.run.events.filter((event) => !event.isPlace);
  assert.ok(nights.length > 0);
  for (const night of nights) {
    if (night.endsAt) assert.ok(night.endsAt > window.nowLocal, night.id);
    const hour = Number(night.startsAt.slice(11, 13) || 12);
    const day = night.startsAt.slice(0, 10);
    const evening = hour < NIGHT_END_HOUR ? addDays(day, -1) : day;
    assert.ok(evening <= window.endDate, night.id);
  }
});

test("GET /api/events is gone", async () => {
  const response = await createApp(() => NOW).request("/api/events");
  assert.equal(response.status, 404);
});
