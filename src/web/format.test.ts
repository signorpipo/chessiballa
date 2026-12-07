import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  certaintyLabel,
  eventsFromResponse,
  formatStart,
  isSafeLink,
  resultMessage,
  sortForDisplay,
  whenLabel,
} from "./format.js";
import { sampleEvent as event, samplePlace as place } from "./test-helpers.js";

describe("formatStart", () => {
  it("shows day and time for a full start", () => {
    const text = formatStart("2026-12-04T23:30");
    assert.match(text, /venerdì 4 dicembre/);
    assert.match(text, /23:30/);
  });

  it("shows only the day when the time is unknown", () => {
    assert.equal(formatStart("2026-12-04"), "venerdì 4 dicembre");
  });

  it("falls back to the raw text for a bad date", () => {
    assert.equal(formatStart("next friday"), "next friday");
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

describe("card labels", () => {
  it("uses opening hours for a place", () => {
    assert.equal(
      whenLabel(place({ openingHours: "Mar-sab 17-02" })),
      "Mar-sab 17-02",
    );
    assert.equal(whenLabel(place()), "Orari da verificare");
  });

  it("says usual hours for a recurring place", () => {
    assert.equal(
      certaintyLabel(place({ certainty: "recurring" })),
      "orari abituali",
    );
    assert.equal(
      certaintyLabel(event({ certainty: "recurring" })),
      "di solito c'è",
    );
  });
});

describe("results", () => {
  it("puts nights before places", () => {
    const sorted = sortForDisplay([place(), event()]);
    assert.deepEqual(
      sorted.map((e) => e.isPlace),
      [false, true],
    );
  });

  it("counts nights in the status line", () => {
    assert.equal(resultMessage([]), "Mi sa che stasera resti a casa.");
    assert.equal(
      resultMessage([place()]),
      "Nessuna serata, ma puoi provare questi locali.",
    );
    assert.equal(resultMessage([event(), place()]), "Trovata 1 serata.");
    assert.equal(resultMessage([event(), event()]), "Trovate 2 serate.");
  });
});

describe("eventsFromResponse", () => {
  it("returns the events of a ready run", () => {
    const events = [event()];
    const json = { status: "ready", source: "sample", run: { events } };
    assert.deepEqual(eventsFromResponse(json), events);
  });

  it("throws while a run is still going on", () => {
    const json = { status: "running", startedAt: "2026-12-11T21:00", log: [] };
    assert.throws(() => eventsFromResponse(json));
  });

  it("throws on anything else", () => {
    for (const json of [null, "oops", 42, {}, { status: "ready" }]) {
      assert.throws(() => eventsFromResponse(json), JSON.stringify(json));
    }
    assert.throws(() =>
      eventsFromResponse({ status: "ready", run: { events: "none" } }),
    );
  });
});
