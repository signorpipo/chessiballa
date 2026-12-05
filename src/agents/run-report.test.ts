import assert from "node:assert/strict";
import { test } from "node:test";
import type { DanceEvent } from "../shared/event.js";
import { UNKNOWN_CARD } from "./membership-cards.js";
import { UNKNOWN_SIGNUP } from "./signup.js";
import {
  diffEvents,
  formatList,
  formatReport,
  pickBaseline,
  summarize,
} from "./run-report.js";

function event(name: string, fields: Partial<DanceEvent> = {}): DanceEvent {
  const startsAt = fields.startsAt ?? "2026-12-05T23:00";
  return {
    id: `${name.toLowerCase().replace(/\W+/g, "-")}-${startsAt.slice(0, 10)}`,
    kind: "dance",
    isPlace: false,
    openingHours: null,
    name,
    venue: name,
    address: null,
    town: "Milano",
    startsAt,
    endsAt: null,
    price: null,
    ...UNKNOWN_CARD,
    ...UNKNOWN_SIGNUP,
    description: "",
    imageUrl: null,
    sourceUrl: "https://a.it/",
    ticketUrl: null,
    links: [],
    lastEntry: null,
    organizer: null,
    certainty: "recurring",
    certaintyNote: "",
    details: {
      images: [],
      djs: [],
      performers: [],
      crowd: [],
      music: [],
      dressCode: null,
      notes: null,
    },
    ...fields,
  };
}

const usage = {
  inputTokens: 10,
  outputTokens: 20,
  cacheWriteTokens: 30,
  cacheReadTokens: 40,
  webSearches: 2,
  webFetches: 3,
  costUsd: 0.25,
};

test("summarize counts events by section and certainty", () => {
  const summary = summarize("runs/a.json", {
    events: [
      event("Toilet"),
      event("Rebel", { certainty: "confirmed" }),
      event("Royal", { kind: "sauna", isPlace: true }),
    ],
    transcript: [
      { step: "researcher", model: "claude-haiku-5-5" },
      { step: "reviewer", model: "claude-sonnet-5-5" },
    ],
    usage,
    seconds: 100,
  });
  assert.equal(summary.failed, false);
  assert.equal(summary.dance, 2);
  assert.equal(summary.extras, 1);
  assert.deepEqual(summary.certainty, { recurring: 2, confirmed: 1 });
  assert.equal(summary.tokens, 100);
  assert.equal(summary.costUsd, 0.25);
  assert.deepEqual(summary.models, [
    { step: "researcher", model: "claude-haiku-5-5" },
    { step: "reviewer", model: "claude-sonnet-5-5" },
  ]);
  assert.equal(
    formatList([summary]),
    "runs/a.json | 2+1 ev | $0.250 | 100 s | 2 searches | " +
      "claude-haiku-5-5,claude-sonnet-5-5",
  );
  assert.match(
    formatReport(summary),
    /models: researcher: claude-haiku-5-5, reviewer: claude-sonnet-5-5/,
  );
});

test("pickBaseline takes the newest earlier run with events, in any path form", () => {
  const files = [
    "runs/2026-12-01T10.json",
    "runs/2026-12-01T11.json",
    "runs/2026-12-01T12.json",
    "runs/2026-12-01T13.json",
  ];
  const failed = (file: string) => !file.includes("T12");
  assert.equal(
    pickBaseline(files, "runs/2026-12-01T13.json", failed),
    "runs/2026-12-01T11.json",
  );
  assert.equal(
    pickBaseline(files, "C:\\repo\\runs\\2026-12-01T13.json", failed),
    "runs/2026-12-01T11.json",
  );
  assert.equal(
    pickBaseline(files, "./runs/2026-12-01T11.json", () => true),
    "runs/2026-12-01T10.json",
  );
  assert.equal(
    pickBaseline(files, "runs/2026-12-01T10.json", () => true),
    undefined,
  );
});

test("summarize reads a failed run saved by an older version", () => {
  const summary = summarize("runs/old.json", {
    error: "400 invalid request",
    costUsd: 1.46,
    seconds: 295,
  });
  assert.equal(summary.failed, true);
  assert.equal(summary.costUsd, 1.46);
  assert.equal(summary.tokens, null);
  assert.equal(summary.dance, null);
  assert.equal(
    formatList([summary]),
    "runs/old.json | FAILED | $1.460 | 295 s | ? searches | ?",
  );
});

test("diffEvents finds new, gone and relabelled events", () => {
  const diff = diffEvents(
    [event("Toilet"), event("Borgo"), event("Royal", { isPlace: true })],
    [
      event("Toilet"),
      event("Borgo", { certainty: "confirmed" }),
      event("Padre XXL"),
    ],
  );
  assert.deepEqual(diff.added, ["Padre XXL (2026-12-05)"]);
  assert.deepEqual(diff.missing, ["Royal (place)"]);
  assert.deepEqual(diff.changed, ["Borgo (2026-12-05): recurring → confirmed"]);
});

test("formatReport shows the comparison, or says there is none", () => {
  const run = summarize("runs/b.json", { events: [event("Toilet")], usage });
  const old = summarize("runs/a.json", { events: [], usage });
  const report = formatReport(run, {
    summary: old,
    diff: diffEvents([], [event("Toilet")]),
  });
  assert.match(report, /cost \$0\.250/);
  assert.match(report, /Against runs\/a\.json/);
  assert.match(report, /new: Toilet \(2026-12-05\)/);
  assert.match(report, /gone: none/);
  assert.match(
    formatReport(run, { summary: old, diff: null }),
    /no events to compare/,
  );
});
