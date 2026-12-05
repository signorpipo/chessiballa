import assert from "node:assert/strict";
import { test } from "node:test";
import { getCycle, getTimeWindow } from "./time-window.js";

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

const cycle = (utc: string) => {
  const { id, searchWindow } = getCycle(new Date(utc));
  return { id, start: searchWindow.start, end: searchWindow.end };
};

test("every day of a cycle searches up to the Sunday after it", () => {
  // Thursday 2026-12-03 to Wednesday 2026-12-09, 11:00 in Rome.
  const days = [3, 4, 5, 6, 7, 8, 9].map((day) => `2026-12-0${day}T10:00:00Z`);
  for (const utc of days) {
    const { id, end } = cycle(utc);
    assert.equal(id, "2026-12-03", utc);
    assert.equal(end, "Sunday 2026-12-13 23:59", utc);
  }
  // From a Thursday the run covers about 11 days.
  assert.equal(cycle(days[0]!).start, "Thursday 2026-12-03 11:00");
});

test("a new cycle starts on Thursday at midnight, Rome time", () => {
  // Rome is one hour ahead of UTC in winter.
  assert.deepEqual(cycle("2026-12-09T22:59:00Z"), {
    id: "2026-12-03",
    start: "Wednesday 2026-12-09 23:59",
    end: "Sunday 2026-12-13 23:59",
  });
  assert.deepEqual(cycle("2026-12-09T23:00:00Z"), {
    id: "2026-12-10",
    start: "Thursday 2026-12-10 00:00",
    end: "Sunday 2026-12-20 23:59",
  });
});

test("the search window keeps the click's time", () => {
  const { searchWindow } = getCycle(new Date("2026-12-05T10:00:00Z"));
  assert.deepEqual(searchWindow, {
    now: "Saturday 2026-12-05 11:00",
    start: "Saturday 2026-12-05 11:00",
    startDate: "2026-12-05",
    endDate: "2026-12-13",
    nowLocal: "2026-12-05T11:00",
    end: "Sunday 2026-12-13 23:59",
  });
});

test("cycles work across the daylight-saving changes", () => {
  // Clocks go forward on Sunday 2027-03-28: the cycle of 2027-03-25 spans the change.
  assert.equal(cycle("2027-03-24T23:00:00Z").id, "2027-03-25"); // 00:00 CET
  assert.equal(cycle("2027-03-28T01:30:00Z").start, "Sunday 2027-03-28 03:30");
  // In summer time Thursday 00:00 is 22:00 UTC on Wednesday.
  assert.equal(cycle("2027-03-31T21:59:00Z").id, "2027-03-25");
  assert.deepEqual(cycle("2027-03-31T22:00:00Z"), {
    id: "2027-04-01",
    start: "Thursday 2027-04-01 00:00",
    end: "Sunday 2027-04-11 23:59",
  });
  // Clocks go back on Sunday 2026-10-25: before it, midnight is 22:00 UTC...
  assert.equal(cycle("2026-10-21T21:59:00Z").id, "2026-10-15");
  assert.equal(cycle("2026-10-21T22:00:00Z").id, "2026-10-22");
  assert.equal(cycle("2026-10-25T01:30:00Z").start, "Sunday 2026-10-25 02:30");
  // ...and after it, 23:00 UTC.
  assert.equal(cycle("2026-10-28T22:59:00Z").id, "2026-10-22");
  assert.deepEqual(cycle("2026-10-28T23:00:00Z"), {
    id: "2026-10-29",
    start: "Thursday 2026-10-29 00:00",
    end: "Sunday 2026-11-08 23:59",
  });
});

test("a cycle crosses the end of the year", () => {
  assert.deepEqual(cycle("2026-12-31T10:00:00Z"), {
    id: "2026-12-31",
    start: "Thursday 2026-12-31 11:00",
    end: "Sunday 2027-01-10 23:59",
  });
  assert.equal(cycle("2027-01-05T10:00:00Z").id, "2026-12-31");
});
