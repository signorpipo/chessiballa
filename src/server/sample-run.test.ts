import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import sampleData from "../../scripts/sample/data/events.json" with { type: "json" };
import sampleLog from "../../scripts/sample/data/log.json" with { type: "json" };
import phrases from "../../scripts/sample/data/phrases.json" with { type: "json" };
import sampleScenarios from "../../scripts/sample/data/scenarios.json" with { type: "json" };
import { getTimeWindow } from "../agents/time-window.js";
import {
  DISCARD_REASONS,
  RUN_ERROR_CODES,
  type ProgressEvent,
} from "../shared/progress.js";
import {
  FALLBACK_REASONS,
  PIPELINE_VERSION,
  type RunResult,
} from "../shared/run.js";
import { buildSampleRun } from "./sample-run.js";
import { withinWindow } from "./within-window.js";

const root = new URL("../../", import.meta.url);

function sampleRun(now: Date): RunResult {
  const response = buildSampleRun(now);
  assert.equal(response.status, "ready");
  if (response.status !== "ready") throw new Error("not ready");
  assert.equal(response.source, "sample");
  return response.run;
}

// A week far from the sample's own, across the March 2027 daylight-saving change, plus
// one click before the sample week (the data moves backwards then).
const CLICKS = [
  ...["22", "23", "24", "25", "26", "27", "28"].flatMap((day) =>
    ["T05:00:00Z", "T15:00:00Z", "T22:30:00Z"].map(
      (time) => new Date(`2027-03-${day}${time}`),
    ),
  ),
  new Date("2027-03-27T22:59:00Z"), // Saturday 23:59 in Rome
  new Date("2026-11-27T20:00:00Z"),
];
const WEEKDAY = (date: string) =>
  new Date(`${date.slice(0, 10)}T12:00:00Z`).getUTCDay();

test("every click still sees at least 5 nights in its window", () => {
  for (const now of CLICKS) {
    // Nights only: places are always shown, so counting them would hide an empty list.
    const visible = withinWindow(sampleRun(now).events, now).filter(
      (event) => !event.isPlace,
    );
    assert.ok(visible.length >= 5, `${now.toISOString()}: ${visible.length}`);
  }
});

test("nights move by whole weeks into the cycle, places take the click date", () => {
  for (const now of CLICKS) {
    const run = sampleRun(now);
    const nights = run.events.filter((event) => !event.isPlace);
    const originals = sampleData.events.filter(
      (event) =>
        !event.isPlace &&
        event.startsAt >= "2026-12-03" &&
        event.startsAt < "2026-12-14",
    );
    assert.equal(nights.length, originals.length);
    nights.forEach((night, index) => {
      const date = night.startsAt.slice(0, 10);
      assert.ok(date >= run.from && date <= run.to, `${night.id} ${run.from}`);
      assert.equal(WEEKDAY(date), WEEKDAY(originals[index]!.startsAt));
      assert.equal(
        night.startsAt.slice(10),
        originals[index]!.startsAt.slice(10),
      );
      assert.ok(night.id.endsWith(date), night.id);
    });
    for (const place of run.events.filter((event) => event.isPlace)) {
      assert.equal(place.startsAt, getTimeWindow(now).startDate);
    }
  }
});

test("one cycle still covers every kind and every certainty", () => {
  // Regenerating the data must not silently drop a kind or a label from the sample.
  const { events } = sampleRun(new Date("2026-12-10T18:00:00Z"));
  assert.deepEqual([...new Set(events.map((event) => event.kind))].sort(), [
    "bar",
    "cruising",
    "dance",
    "sauna",
  ]);
  assert.deepEqual(
    [...new Set(events.map((event) => event.certainty))].sort(),
    ["confirmed", "recurring", "unverified"],
  );
});

test("the sample run is clean: unique ids, no sources, no working fields, no cost", () => {
  const run = sampleRun(new Date("2026-12-10T18:00:00Z"));
  const ids = run.events.map((event) => event.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(run.version, PIPELINE_VERSION);
  assert.equal(run.costUsd, 0);
  assert.equal(run.from, "2026-12-10");
  assert.equal(run.to, "2026-12-20");
  // The replay ends with "found N nights": N must be what the page gets.
  assert.deepEqual(run.log.at(-1), {
    type: "done",
    events: run.events.length,
    ms: run.log.at(-1)!.ms,
  });
  for (const event of run.events) {
    assert.equal(event.sourceUrl, null);
    assert.ok(!Object.keys(event).some((key) => key.startsWith("_")), event.id);
    for (const image of [event.imageUrl, ...event.details.images]) {
      if (image?.startsWith("/")) {
        assert.ok(existsSync(new URL(`public${image}`, root)), image);
      }
    }
  }
});

test("the sample logs and scenarios use only the shapes in shared/", () => {
  // A Record, so a new event type the sample doesn't know about fails the typecheck.
  const types: Record<ProgressEvent["type"], true> = {
    stage: true,
    search: true,
    search_done: true,
    fetch: true,
    fetch_done: true,
    tool_error: true,
    other_tool: true,
    discard: true,
    error: true,
    done: true,
  };
  const scenarios = Object.entries(
    sampleScenarios.scenarios as Record<
      string,
      {
        log: Record<string, unknown>[];
        source?: string;
        fallbackReason?: string;
      }
    >,
  );
  const logs = [
    ["log.json", sampleLog as Record<string, unknown>[]] as const,
    ...scenarios.map(([name, { log }]) => [name, log] as const),
  ];
  for (const [name, log] of logs) {
    for (const line of log) {
      const where = `${name}: ${JSON.stringify(line)}`;
      assert.ok(Object.hasOwn(types, String(line.type)), where);
      if (line.type === "discard") {
        assert.match(String(line.text), /^Scartata /, where);
        assert.ok(DISCARD_REASONS.includes(line.reason as never), where);
      }
      if (line.type === "error")
        assert.ok(RUN_ERROR_CODES.includes(line.code as never), where);
    }
  }
  for (const [name, { source, fallbackReason }] of scenarios) {
    if (fallbackReason === undefined) continue;
    assert.ok(FALLBACK_REASONS.includes(fallbackReason as never), name);
    // Only a fallback has a reason: the type allows it with `previous` and `sample` only.
    assert.ok(source === "previous" || source === "sample", name);
  }
  for (const reason of Object.keys(phrases.discard))
    assert.ok(DISCARD_REASONS.includes(reason as never), reason);
});

test("no invented name is a real venue, night, DJ or organiser", () => {
  const read = (file: string) => readFileSync(new URL(file, root), "utf8");
  const real = new Set<string>();
  for (const file of ["src/agents/places.ts", "src/agents/weekly-nights.ts"]) {
    for (const [, name] of read(file).matchAll(
      /(?:name|venue|organizer): "([^"]+)"/g,
    )) {
      real.add(name!.toLowerCase());
    }
  }
  for (const line of read("src/agents/prompts/known-sources.md").split("\n")) {
    real.add(line.trim().toLowerCase());
    // Table cells, and their first part before a comma ("Amnesia, Via ...").
    for (const cell of line.split("|")) {
      real.add(cell.trim().toLowerCase());
      real.add(cell.split(",")[0]!.trim().toLowerCase());
    }
  }
  real.delete("");

  const run = sampleRun(new Date("2026-12-10T18:00:00Z"));
  for (const event of run.events) {
    const names = [
      event.name,
      event.venue,
      event.organizer,
      ...event.details.djs,
      ...event.details.performers,
    ];
    for (const name of names) {
      if (name)
        assert.ok(!real.has(name.toLowerCase()), `${event.id}: ${name}`);
    }
  }
});
