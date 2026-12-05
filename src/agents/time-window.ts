// Time windows, in Europe/Rome time.
// - The display window (`getTimeWindow`): from now until the end of Sunday; on Saturday
//   and Sunday it also covers the following week, shown later as two sections.
// - The weekly cycle (`getCycle`): Thursday 00:00 to Wednesday 23:59. One saved run serves
//   a whole cycle, so it searches from the click to the end of the Sunday after the cycle.

const TIME_ZONE = "Europe/Rome";
const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export type TimeWindow = {
  /** Local "now", e.g. "Thursday 2026-11-26 15:04". */
  now: string;
  /** Same as `now`: the window starts at the click. */
  start: string;
  /** Calendar date of the click, e.g. "2026-11-26". */
  startDate: string;
  /** Calendar date of the last day (a Sunday). */
  endDate: string;
  /** The click as local text, e.g. "2026-11-26T15:04". */
  nowLocal: string;
  /** End of the last day, e.g. "Sunday 2026-11-29 23:59". */
  end: string;
};

/** The window the page shows, which also knows how to split it. */
export type DisplayWindow = TimeWindow & {
  /** True when the click is on Saturday or Sunday: the page shows two sections. */
  twoSections: boolean;
};

/** Year, month, day, ISO weekday (1 = Monday) and time of a moment in Rome. */
function romeParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "long",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    isoWeekday: WEEKDAYS.indexOf(get("weekday")) + 1,
    time: `${get("hour")}:${get("minute")}`,
  };
}

/** "Weekday YYYY-MM-DD" for a calendar date `addDays` after the given one. */
function calendarDay(
  year: number,
  month: number,
  day: number,
  addDays = 0,
): string {
  // Date.UTC handles month and year overflow; UTC avoids daylight-saving surprises.
  const date = new Date(Date.UTC(year, month - 1, day + addDays));
  const weekday = WEEKDAYS[(date.getUTCDay() + 6) % 7];
  return `${weekday} ${date.toISOString().slice(0, 10)}`;
}

/** A window from the click until the end of the day `daysToEnd` days later. */
function windowUntil(now: Date, daysToEnd: number): TimeWindow {
  const { year, month, day, time } = romeParts(now);
  const today = calendarDay(year, month, day);
  const lastDay = calendarDay(year, month, day, daysToEnd);
  const nowText = `${today} ${time}`;
  return {
    now: nowText,
    start: nowText,
    startDate: today.slice(-10),
    endDate: lastDay.slice(-10),
    nowLocal: `${today.slice(-10)}T${time}`,
    end: `${lastDay} 23:59`,
  };
}

/** The window the page shows: until Sunday, or next Sunday on a weekend. */
export function getTimeWindow(now: Date = new Date()): DisplayWindow {
  const { isoWeekday } = romeParts(now);
  const twoSections = isoWeekday >= 6;
  const daysToSunday = 7 - isoWeekday + (twoSections ? 7 : 0);
  return { ...windowUntil(now, daysToSunday), twoSections };
}

export type Cycle = {
  /** Date of the Thursday that opened the cycle, e.g. "2026-12-03". */
  id: string;
  /** What a run searches: from the click to the end of the Sunday after the cycle. */
  searchWindow: TimeWindow;
};

const THURSDAY = 4;
/** From the Thursday that opens a cycle to the Sunday after its Wednesday. */
const CYCLE_TO_SEARCH_END = 10;

export function getCycle(now: Date = new Date()): Cycle {
  const { year, month, day, isoWeekday } = romeParts(now);
  const daysSinceThursday = (isoWeekday - THURSDAY + 7) % 7;
  return {
    id: calendarDay(year, month, day, -daysSinceThursday).slice(-10),
    searchWindow: windowUntil(now, CYCLE_TO_SEARCH_END - daysSinceThursday),
  };
}
