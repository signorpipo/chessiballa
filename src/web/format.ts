// Pure helpers that turn event data into the texts the page shows. Kept apart from the
// React components so they can be tested without a browser.
import type { Certainty, DanceEvent } from "../shared/event.js";
import type { RunResponse, RunResult } from "../shared/run.js";

const CERTAINTY_LABELS: Record<Certainty, string> = {
  confirmed: "confermata",
  recurring: "di solito c'è",
  unverified: "da verificare",
};

const dateFormatter = new Intl.DateTimeFormat("it-IT", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

const dayFormatter = new Intl.DateTimeFormat("it-IT", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

// A bad date from the server must not break the whole list: show the raw text instead.
// "2026-11-28" (time unknown) would parse as UTC midnight, so build it as a local day
// and show it without a time.
export function formatStart(startsAt: string): string {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startsAt);
  if (dateOnly) {
    const [, year, month, day] = dateOnly.map(Number);
    return dayFormatter.format(new Date(year!, month! - 1, day));
  }
  const date = new Date(startsAt);
  return Number.isNaN(date.getTime()) ? startsAt : dateFormatter.format(date);
}

// Only well-formed https links are shown.
export function isSafeLink(value: string | null): value is string {
  if (!value) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** The "when" line of a card: opening hours for a place, the start for a night. */
export function whenLabel(event: DanceEvent): string {
  return event.isPlace
    ? (event.openingHours ?? "Orari da verificare")
    : formatStart(event.startsAt);
}

export function certaintyLabel(event: DanceEvent): string {
  return event.isPlace && event.certainty === "recurring"
    ? "orari abituali"
    : CERTAINTY_LABELS[event.certainty];
}

/** Nights first: places open every day and would push them down the page. */
export function sortForDisplay(events: DanceEvent[]): DanceEvent[] {
  return [
    ...events.filter((event) => !event.isPlace),
    ...events.filter((event) => event.isPlace),
  ];
}

/** The status line shown above the cards once the results are in. */
export function resultMessage(events: DanceEvent[]): string {
  if (events.length === 0) return "Mi sa che stasera resti a casa.";
  const nights = events.filter((event) => !event.isPlace).length;
  if (nights === 0) return "Nessuna serata, ma puoi provare questi locali.";
  return nights === 1 ? "Trovata 1 serata." : `Trovate ${nights} serate.`;
}

/**
 * The events of a ready run from the /api/run answer. Anything else, including a run still
 * going on, throws: the page shows its error line.
 */
export function eventsFromResponse(json: unknown): DanceEvent[] {
  // Server data is untrusted: every field is checked before use.
  const response = json as {
    status?: RunResponse["status"];
    run?: Partial<RunResult>;
  } | null;
  const events =
    response?.status === "ready" ? response.run?.events : undefined;
  if (!Array.isArray(events)) throw new Error("Unexpected response shape");
  return events;
}
