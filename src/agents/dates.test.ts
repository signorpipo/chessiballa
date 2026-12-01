import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, isDate, isInWindow, nightTimes } from "./dates.js";
import { TUESDAY_WINDOW } from "./test-helpers.js";
import { getTimeWindow } from "./time-window.js";

test("isDate accepts only real calendar dates", () => {
  assert.ok(isDate("2026-12-31"));
  for (const text of ["2026-02-30", "31/12/2026", "", undefined])
    assert.ok(!isDate(text), String(text));
});

test("addDays crosses months and years", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("a night that starts after midnight falls on the day after its evening", () => {
  for (const start of ["00:00", "24:00"])
    assert.deepEqual(nightTimes("2026-12-05", start, "05:00"), {
      startsAt: "2026-12-06T00:00",
      endsAt: "2026-12-06T05:00",
      afterMidnight: true,
    });
});

test("a night that starts in the evening ends on the next day", () => {
  assert.deepEqual(nightTimes("2026-12-04", "23:30", "05:00"), {
    startsAt: "2026-12-04T23:30",
    endsAt: "2026-12-05T05:00",
    afterMidnight: false,
  });
  assert.equal(
    nightTimes("2026-12-06", "21:00", "24:00").endsAt,
    "2026-12-07T00:00",
  );
});

test("a daytime party ends on the same day", () => {
  assert.equal(
    nightTimes("2026-12-06", "15:00", "21:00").endsAt,
    "2026-12-06T21:00",
  );
});

test("without a start time only the date is kept", () => {
  for (const start of ["unknown", undefined, "25:00", "23:75"])
    assert.deepEqual(nightTimes("2026-12-06", start, "05:00"), {
      startsAt: "2026-12-06",
      endsAt: null,
      afterMidnight: false,
    });
});

test("isInWindow keeps Sunday's after-midnight night and drops Monday", () => {
  const inWindow = (date: string, start?: string, end?: string) =>
    isInWindow(date, nightTimes(date, start, end), TUESDAY_WINDOW);
  assert.ok(inWindow("2026-12-06", "00:00"));
  assert.ok(inWindow("2026-12-01"));
  assert.ok(!inWindow("2026-12-07", "20:00"));
  assert.ok(!inWindow("2026-11-28", "23:00"));
});

test("isInWindow keeps last evening's night only while it is still open", () => {
  // Sunday 02:30 in Rome.
  const window = getTimeWindow(new Date("2026-12-06T01:30:00Z"));
  const saturday = (end: string) =>
    isInWindow("2026-12-05", nightTimes("2026-12-05", "23:00", end), window);
  assert.ok(saturday("05:00"));
  assert.ok(!saturday("02:00"));
});
