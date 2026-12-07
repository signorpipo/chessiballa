// The invented sample run, moved to the current cycle: what `npm run dev` shows and the
// last fallback when neither a real run nor the previous cycle's run is available.
// The data is made up (scripts/sample/build.mjs writes it); here we only take one cycle of
// it, move it by whole weeks so every night keeps its weekday, and wrap it as a RunResult.

import sampleData from "../../scripts/sample/data/events.json" with { type: "json" };
import sampleLog from "../../scripts/sample/data/log.json" with { type: "json" };
import { getCycle, getTimeWindow } from "../agents/time-window.js";
import type { DanceEvent } from "../shared/event.js";
import type { LoggedProgress } from "../shared/progress.js";
import { PIPELINE_VERSION, type RunResponse } from "../shared/run.js";

/** The Thursday that opens the cycle of invented nights we use. */
const SAMPLE_CYCLE_START = "2026-12-03";
/** From that Thursday to the end of the cycle's search window (the Sunday after). */
const CYCLE_SEARCH_DAYS = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_AT_END = /\d{4}-\d{2}-\d{2}$/;

// JSON imports are typed loosely (kind: string...); the generator writes DanceEvents.
const EVENTS = sampleData.events as unknown as DanceEvent[];
const LOG = sampleLog as unknown as LoggedProgress[];

/** Moves a "YYYY-MM-DD..." text by whole days, keeping whatever follows the date. */
function shiftDate(text: string, days: number): string {
  // Noon UTC: daylight saving can never push the date over midnight.
  const date = new Date(`${text.slice(0, 10)}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10) + text.slice(10);
}

/** The log with its closing "done" line counting `count` events. */
export function withDoneCount(
  log: LoggedProgress[],
  count: number,
): LoggedProgress[] {
  return log.map((entry) =>
    entry.type === "done" ? { ...entry, events: count } : entry,
  );
}

export function buildSampleRun(now: Date): RunResponse {
  const cycle = getCycle(now);
  const clickDate = getTimeWindow(now).startDate;
  const weeks = Math.round(
    (Date.parse(cycle.id) - Date.parse(SAMPLE_CYCLE_START)) / (7 * DAY_MS),
  );
  const days = weeks * 7;
  const lastDay = shiftDate(SAMPLE_CYCLE_START, CYCLE_SEARCH_DAYS);

  const events = EVENTS.filter(
    (event) =>
      event.isPlace ||
      (event.startsAt.slice(0, 10) >= SAMPLE_CYCLE_START &&
        event.startsAt.slice(0, 10) <= lastDay),
  ).map((event): DanceEvent => {
    // Drop the generator's working fields (_origin, _image).
    const clean = Object.fromEntries(
      Object.entries(event).filter(([key]) => !key.startsWith("_")),
    ) as DanceEvent;
    if (clean.isPlace) return { ...clean, startsAt: clickDate };
    return {
      ...clean,
      id: clean.id.replace(DATE_AT_END, (date) => shiftDate(date, days)),
      startsAt: shiftDate(clean.startsAt, days),
      endsAt: clean.endsAt && shiftDate(clean.endsAt, days),
    };
  });

  return {
    status: "ready",
    source: "sample",
    run: {
      version: PIPELINE_VERSION,
      startedAt: cycle.searchWindow.nowLocal,
      from: cycle.id,
      to: cycle.searchWindow.endDate,
      events,
      // The saved log ends with the count of all 96 nights; this run keeps one cycle.
      log: withDoneCount(LOG, events.length),
      seconds: (LOG.at(-1)?.ms ?? 0) / 1000,
      // Nothing was spent: the sample is invented.
      costUsd: 0,
    },
  };
}
