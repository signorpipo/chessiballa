import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sampleEvent, samplePlace, sampleRun } from "../data/test-helpers.js";
import {
  certaintyBadge,
  dayLabel,
  detailRows,
  groupByDay,
  logLine,
  logSummary,
  mapsUrl,
  nightDay,
  placeLine,
  resultText,
  rowLinks,
  sourceNote,
  timeOf,
} from "./format.js";

describe("days", () => {
  it("puts a night that starts after midnight on the evening before", () => {
    assert.equal(nightDay("2026-12-12T23:30"), "2026-12-12");
    assert.equal(nightDay("2026-12-13T02:00"), "2026-12-12");
    assert.equal(nightDay("2026-12-13T06:00"), "2026-12-13");
    assert.equal(nightDay("2026-12-01T01:00"), "2026-11-30");
    assert.equal(nightDay("2026-12-13"), "2026-12-13");
    assert.equal(nightDay("sabato"), null);
  });

  it("names the day in Italian, capitalised", () => {
    assert.equal(dayLabel("2026-12-12"), "Sabato 12 dicembre");
  });

  it("groups by evening in date order, each day by start time", () => {
    const groups = groupByDay([
      sampleEvent({ id: "c", startsAt: "2026-12-12T23:00" }),
      sampleEvent({ id: "a", startsAt: "2026-12-11T22:00" }),
      sampleEvent({ id: "b", startsAt: "2026-12-12T19:00" }),
      sampleEvent({ id: "d", startsAt: "2026-12-13T01:00" }),
    ]);
    assert.deepEqual(
      groups.map((group) => [group.day, group.events.map((e) => e.id)]),
      [
        ["2026-12-11", ["a"]],
        ["2026-12-12", ["b", "c", "d"]],
      ],
    );
  });

  it("keeps a night with an unreadable date, last", () => {
    const groups = groupByDay([
      sampleEvent({ id: "x", startsAt: "presto" }),
      sampleEvent({ id: "a", startsAt: "2026-12-11T22:00" }),
    ]);
    assert.deepEqual(
      groups.map((group) => group.label),
      ["Venerdì 11 dicembre", "Data da verificare"],
    );
  });
});

describe("row texts", () => {
  it("reads the start time only when there is one", () => {
    assert.equal(timeOf("2026-12-12T23:30"), "23:30");
    assert.equal(timeOf("2026-12-12"), null);
    assert.equal(timeOf(null), null);
  });

  it("labels only the nights that are not sure", () => {
    assert.equal(certaintyBadge(sampleEvent()), null);
    assert.equal(
      certaintyBadge(sampleEvent({ certainty: "recurring" })),
      "Di solito c'è",
    );
    assert.equal(
      certaintyBadge(sampleEvent({ certainty: "unverified" })),
      "Da verificare",
    );
    assert.equal(certaintyBadge(samplePlace({ certainty: "recurring" })), null);
  });

  it("joins venue and town with a comma, without repeating the town", () => {
    assert.equal(placeLine(sampleEvent()), "Magazzini Sud, Milano");
    assert.equal(
      placeLine(sampleEvent({ venue: "Milano", town: "Milano" })),
      "Milano",
    );
    assert.equal(
      placeLine(samplePlace({ name: "Bagni Nord", venue: "Bagni Nord" })),
      "Milano",
    );
  });
});

describe("details", () => {
  it("leaves out what is missing", () => {
    const labels = detailRows(sampleEvent()).map((row) => row.label);
    assert.deepEqual(labels, ["Prezzo", "Certezza"]);
  });

  it("explains card and sign-up in words", () => {
    const rows = detailRows(
      sampleEvent({
        cardNeeded: true,
        cardName: "ARCO",
        signup: "optional",
        signupNote: "Un drink incluso.",
      }),
    );
    assert.deepEqual(
      rows.filter((row) => ["Tessera", "Lista"].includes(row.label)),
      [
        { label: "Tessera", text: "Serve la tessera ARCO" },
        { label: "Lista", text: "Facoltativa. Un drink incluso." },
      ],
    );
  });

  it("builds the map link from the address", () => {
    assert.equal(mapsUrl(sampleEvent()), null);
    assert.equal(
      mapsUrl(sampleEvent({ address: "Via Roma 1" })),
      "https://www.google.com/maps/search/?api=1&query=Via%20Roma%201%2C%20Milano",
    );
  });

  it("keeps https links only, each once", () => {
    const links = rowLinks(
      sampleEvent({
        ticketUrl: "javascript:alert(1)",
        links: [
          { kind: "instagram", url: "https://instagram.com/velluto" },
          { kind: "website", url: "https://example.com/velluto" },
        ],
      }),
    );
    assert.deepEqual(links, [
      { label: "Instagram", url: "https://instagram.com/velluto" },
      { label: "Sito", url: "https://example.com/velluto" },
    ]);
  });
});

describe("log and status", () => {
  it("turns log entries into plain lines and skips the rest", () => {
    assert.equal(
      logLine({
        type: "search",
        role: "researcher",
        query: "gay milano",
        ms: 1,
      }),
      "Cerco «gay milano»",
    );
    assert.equal(
      logLine({
        type: "fetch",
        role: "researcher",
        url: "https://www.example.org/x",
        ms: 2,
      }),
      "Leggo example.org",
    );
    assert.equal(
      logLine({
        type: "search_done",
        role: "researcher",
        query: "x",
        results: 3,
        ms: 3,
      }),
      null,
    );
  });

  it("sums the log up in one line", () => {
    assert.equal(
      logSummary([
        { type: "search", role: "researcher", query: "x", ms: 1 },
        { type: "fetch", role: "researcher", url: "https://a.it", ms: 2 },
        { type: "fetch", role: "researcher", url: "https://b.it", ms: 3 },
      ]),
      "2 siti letti, 1 ricerca",
    );
  });

  it("says what was found", () => {
    assert.equal(resultText(0, 0), "Mi sa che stasera resti a casa.");
    assert.equal(resultText(0, 2), "Nessuna serata, ma ci sono altri posti.");
    assert.equal(resultText(1, 0), "Ho trovato 1 serata.");
    assert.equal(resultText(3, 1), "Ho trovato 3 serate.");
  });

  it("warns when the nights are an example or last week's", () => {
    const run = sampleRun();
    assert.match(
      sourceNote({ status: "ready", source: "sample", run }) ?? "",
      /inventate/,
    );
    assert.match(
      sourceNote({ status: "ready", source: "previous", run }) ?? "",
      /settimana scorsa/,
    );
    assert.equal(sourceNote({ status: "ready", source: "cache", run }), null);
  });
});
