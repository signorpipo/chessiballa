import assert from "node:assert/strict";
import { test } from "node:test";
import { getTimeWindow } from "./time-window.js";

const window = (utc: string) => getTimeWindow(new Date(utc));

test("on a weekday the window ends on that week's Sunday", () => {
  const { now, startDate, endDate, end, twoSections } = window(
    "2026-12-01T10:00:00Z",
  );
  assert.equal(now, "Tuesday 2026-12-01 11:00");
  assert.equal(startDate, "2026-12-01");
  assert.equal(endDate, "2026-12-06");
  assert.equal(end, "Sunday 2026-12-06 23:59");
  assert.equal(twoSections, false);
});

test("on Saturday and Sunday it also covers the next week", () => {
  for (const day of ["2026-12-05", "2026-12-06"]) {
    const { endDate, twoSections } = window(`${day}T10:00:00Z`);
    assert.equal(endDate, "2026-12-13");
    assert.equal(twoSections, true);
  }
});

test("it uses Rome's time, whatever the server's time zone", () => {
  // 23:30 UTC on Sunday is already Monday in Rome.
  assert.equal(window("2026-12-06T23:30:00Z").startDate, "2026-12-07");
  // Summer time is two hours ahead of UTC.
  assert.equal(window("2026-07-01T10:00:00Z").nowLocal, "2026-07-01T12:00");
});

test("it crosses the end of the year", () => {
  assert.equal(window("2026-12-29T10:00:00Z").endDate, "2027-01-03");
});
