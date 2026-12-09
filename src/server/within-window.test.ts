import assert from "node:assert/strict";
import { test } from "node:test";
import { sampleEvent as night, samplePlace } from "../web/data/test-helpers.js";
import { withinWindow } from "./within-window.js";

// Rome is UTC+1 in December. The window of a Friday click ends on Sunday 2026-12-13.
const FRIDAY_AFTERNOON = new Date("2026-12-11T14:00:00Z");
const FRIDAY_1AM = new Date("2026-12-11T00:00:00Z");
const SUNDAY_AFTERNOON = new Date("2026-12-13T14:00:00Z");

const kept = (event: ReturnType<typeof night>, now: Date) =>
  withinWindow([event], now).length === 1;

test("a night that is over is dropped", () => {
  const over = night({
    startsAt: "2026-12-10T22:00",
    endsAt: "2026-12-11T04:00",
  });
  assert.equal(kept(over, FRIDAY_AFTERNOON), false);
});

test("a night still going on after midnight is kept", () => {
  const going = night({
    startsAt: "2026-12-10T23:30",
    endsAt: "2026-12-11T03:00",
  });
  assert.equal(kept(going, FRIDAY_1AM), true);
});

test("a Sunday-evening night starting 00:30 on Monday belongs to Sunday", () => {
  const late = night({ startsAt: "2026-12-14T00:30", endsAt: null });
  assert.equal(kept(late, SUNDAY_AFTERNOON), true);
  // From a Friday the window ends on Sunday: still kept, as Sunday's evening.
  assert.equal(kept(late, FRIDAY_AFTERNOON), true);
});

test("a night after the window's end is dropped", () => {
  assert.equal(
    kept(night({ startsAt: "2026-12-14T22:00" }), FRIDAY_AFTERNOON),
    false,
  );
});

test("places always stay", () => {
  const place = samplePlace({ startsAt: "2026-01-01" });
  assert.equal(kept(place, FRIDAY_AFTERNOON), true);
});

test("a date-only start works", () => {
  assert.equal(kept(night({ startsAt: "2026-12-12" }), FRIDAY_AFTERNOON), true);
  assert.equal(
    kept(night({ startsAt: "2026-12-20" }), FRIDAY_AFTERNOON),
    false,
  );
});

test("keeps the order and does not change the input", () => {
  const events = [
    night({ id: "a", startsAt: "2026-12-12T23:00" }),
    night({ id: "over", startsAt: "2026-12-01T23:00" }),
    samplePlace({ id: "b" }),
    night({ id: "c", startsAt: "2026-12-11T22:00" }),
  ];
  const copy = structuredClone(events);
  const result = withinWindow(events, FRIDAY_AFTERNOON);
  assert.deepEqual(
    result.map((event) => event.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(events, copy);
});
