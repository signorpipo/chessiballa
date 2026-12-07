// Date rules for nights. Dates are local (Europe/Rome) text: "2026-12-05" for a day and
// "2026-12-05T23:30" for a moment, so they compare in order as plain strings.

import type { TimeWindow } from "./time-window.js";

const WEEKDAYS_IT = [
  "domenica",
  "lunedì",
  "martedì",
  "mercoledì",
  "giovedì",
  "venerdì",
  "sabato",
];
/** A night that starts before this hour belongs to the evening before. */
export const NIGHT_END_HOUR = 6;
/** Used when the end time is unknown, to tell if a night is still going on. */
const USUAL_HOURS = 6;

export function isDate(text: string | undefined): text is string {
  return (
    !!text &&
    /^\d{4}-\d{2}-\d{2}$/.test(text) &&
    !Number.isNaN(Date.parse(text)) &&
    new Date(text).toISOString().startsWith(text)
  );
}

export function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** 0 = Sunday, 6 = Saturday. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00Z`).getUTCDay();
}

export function weekdayName(date: string): string {
  return WEEKDAYS_IT[weekdayOf(date)]!;
}

/** "23:30" as given, "24:00" as "00:00", null if it isn't a time. */
function clock(text: string | null | undefined): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text ?? "");
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59) return null;
  return `${String(hours % 24).padStart(2, "0")}:${match[2]}`;
}

export type NightTimes = {
  startsAt: string;
  endsAt: string | null;
  /** True if the night starts after midnight, on the day after its evening. */
  afterMidnight: boolean;
};

/**
 * Calendar start and end of a night. `date` is the evening it belongs to: Saturday with
 * start 00:00 is the night between Saturday and Sunday. The end is the first moment with
 * that time after the start.
 */
export function nightTimes(
  date: string,
  startText?: string | null,
  endText?: string | null,
): NightTimes {
  const start = clock(startText);
  const end = clock(endText);
  if (!start) return { startsAt: date, endsAt: null, afterMidnight: false };
  const afterMidnight = Number(start.slice(0, 2)) < NIGHT_END_HOUR;
  const startDay = afterMidnight ? addDays(date, 1) : date;
  const endDay = end && end > start ? startDay : addDays(startDay, 1);
  return {
    startsAt: `${startDay}T${start}`,
    endsAt: end ? `${endDay}T${end}` : null,
    afterMidnight,
  };
}

/** True if a night starts in the window, or started before it and is still going on. */
export function isInWindow(
  date: string,
  times: NightTimes,
  window: TimeWindow,
): boolean {
  if (date > window.endDate) return false;
  return (times.endsAt ?? assumedEnd(times.startsAt)) > window.nowLocal;
}

function assumedEnd(startsAt: string): string {
  if (!startsAt.includes("T")) return `${addDays(startsAt, 1)}T06:00`;
  const end = new Date(`${startsAt}Z`);
  end.setUTCHours(end.getUTCHours() + USUAL_HOURS);
  return end.toISOString().slice(0, 16);
}
