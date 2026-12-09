// Pure helpers of the lite page: grouping the nights by day, the texts of each row and its
// details, and the plain log lines. Written for this page only: the main page has its own.
import type { DanceEvent, EventKind } from "../../shared/event.js";
import type { LoggedProgress } from "../../shared/progress.js";
import type { RunResponse } from "../../shared/run.js";
import { isSafeLink } from "../data/run.js";

/** A night that starts before this hour belongs to the evening before, as in the window. */
const NIGHT_ENDS_AT = 6;

export type DayGroup = { day: string; label: string; events: DanceEvent[] };

/** "2026-12-12" for a night, the evening it belongs to. Null when the date is unreadable. */
export function nightDay(startsAt: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(startsAt);
  if (!match) return null;
  const [, year, month, day, hour] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (hour !== undefined && Number(hour) < NIGHT_ENDS_AT)
    date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

const dayFormatter = new Intl.DateTimeFormat("it-IT", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** "Sabato 12 dicembre". */
export function dayLabel(day: string): string {
  const text = dayFormatter.format(new Date(`${day}T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The nights by evening, in date order, each day by start time. Nights with an unreadable
 * date go last, under "Data da verificare", so none is hidden.
 */
export function groupByDay(events: DanceEvent[]): DayGroup[] {
  const groups = new Map<string, DanceEvent[]>();
  for (const event of events) {
    const day = nightDay(event.startsAt) ?? "";
    groups.set(day, [...(groups.get(day) ?? []), event]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)))
    .map(([day, list]) => ({
      day,
      label: day ? dayLabel(day) : "Data da verificare",
      events: [...list].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    }));
}

/** Nights in the main list, every other kind among the other places, as on the main page. */
export function splitByKind(events: DanceEvent[]): {
  nights: DanceEvent[];
  places: DanceEvent[];
} {
  return {
    nights: events.filter((event) => event.kind === "dance"),
    places: events.filter((event) => event.kind !== "dance"),
  };
}

/** "23:30", or null when only the day is known. */
export function timeOf(startsAt: string | null): string | null {
  return /T(\d{2}:\d{2})/.exec(startsAt ?? "")?.[1] ?? null;
}

const KIND_LABELS: Record<EventKind, string> = {
  dance: "Serata",
  bar: "Bar",
  sauna: "Sauna",
  cruising: "Cruising",
};

export function kindLabel(kind: EventKind): string {
  return KIND_LABELS[kind] ?? kind;
}

/** The small label at the right of a row; a confirmed night needs none. */
export function certaintyBadge(event: DanceEvent): string | null {
  if (event.certainty === "unverified") return "Da verificare";
  if (event.certainty === "recurring")
    return event.isPlace ? null : "Di solito c'è";
  return null;
}

/** "Lanterna, Milano": venue and town, without repeating the town or the name. */
export function placeLine(event: DanceEvent): string {
  return event.venue && event.venue !== event.town && event.venue !== event.name
    ? `${event.venue}, ${event.town}`
    : event.town;
}

/** A Google Maps search for the address; the data never holds a maps link. */
export function mapsUrl(event: DanceEvent): string | null {
  if (!event.address) return null;
  const query = encodeURIComponent(`${event.address}, ${event.town}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export type Detail = { label: string; text: string };

/** What the open row shows, in reading order; missing values are left out. */
export function detailRows(event: DanceEvent): Detail[] {
  const end = timeOf(event.endsAt);
  const d = event.details;
  const rows: [string, string | null | undefined][] = [
    ["Orari", event.isPlace ? event.openingHours : null],
    ["Fino alle", event.isPlace ? null : end],
    ["Ultimo ingresso", event.lastEntry],
    ["Prezzo", event.price],
    ["Tessera", cardText(event)],
    ["Lista", signupText(event)],
    ["Organizza", event.organizer],
    ["Dj", d?.djs?.join(", ")],
    ["Sul palco", d?.performers?.join(", ")],
    ["Musica", d?.music?.join(", ")],
    ["Pubblico", d?.crowd?.join(", ")],
    ["Dress code", d?.dressCode],
    ["Note", d?.notes],
    ["Indirizzo", event.address],
    ["Certezza", event.certaintyNote],
  ];
  return rows
    .filter((row): row is [string, string] => Boolean(row[1]))
    .map(([label, text]) => ({ label, text }));
}

function cardText(event: DanceEvent): string | null {
  if (event.cardNeeded === false) return "Non serve";
  if (event.cardNeeded !== true) return null;
  const card = event.cardName
    ? `Serve la tessera ${event.cardName}`
    : "Serve la tessera";
  return event.cardNote ? `${card}. ${event.cardNote}` : card;
}

function signupText(event: DanceEvent): string | null {
  const base =
    event.signup === "required"
      ? "Obbligatoria"
      : event.signup === "optional"
        ? "Facoltativa"
        : event.signup === "no"
          ? "Non c'è"
          : null;
  if (!base) return event.signupNote;
  return event.signupNote ? `${base}. ${event.signupNote}` : base;
}

export type RowLink = { label: string; url: string };

/** The links of the open row, https only, each once. */
export function rowLinks(event: DanceEvent): RowLink[] {
  const named: [string, string | null][] = [
    ["Biglietti", event.ticketUrl],
    ["Iscrizione", event.signupUrl],
    ...event.links.map((link): [string, string] => [
      linkLabel(link.kind),
      link.url,
    ]),
    ["Fonte", event.sourceUrl],
    ["Mappa", mapsUrl(event)],
  ];
  const seen = new Set<string>();
  const links: RowLink[] = [];
  for (const [label, url] of named) {
    if (!isSafeLink(url) || seen.has(url)) continue;
    seen.add(url);
    links.push({ label, url });
  }
  return links;
}

function linkLabel(kind: string): string {
  if (kind === "instagram") return "Instagram";
  if (kind === "telegram") return "Telegram";
  return "Sito";
}

/** One plain line of the agents' log, or null for entries that add nothing to read. */
export function logLine(entry: LoggedProgress): string | null {
  switch (entry.type) {
    case "stage":
      return {
        researcher: "Comincio a cercare",
        reviewer: "Scelgo cosa tenere",
        formatter: "Preparo le schede",
      }[entry.role];
    case "search":
      return `Cerco «${entry.query}»`;
    case "fetch": {
      const host = hostOf(entry.url);
      return host ? `Leggo ${host}` : "Leggo un sito";
    }
    case "discard":
      return entry.text;
    case "error":
      return "La ricerca si è fermata";
    case "done":
      return entry.events === 1
        ? "Fatto: 1 scheda"
        : `Fatto: ${entry.events} schede`;
    default:
      return null;
  }
}

/** The log once it is over, in one line: "12 siti letti, 5 ricerche". */
export function logSummary(log: LoggedProgress[]): string {
  const fetches = log.filter((entry) => entry.type === "fetch").length;
  const searches = log.filter((entry) => entry.type === "search").length;
  const sites = fetches === 1 ? "1 sito letto" : `${fetches} siti letti`;
  const queries = searches === 1 ? "1 ricerca" : `${searches} ricerche`;
  return `${sites}, ${queries}`;
}

/** The status line once the results are in. */
export function resultText(nights: number, places: number): string {
  if (nights === 0 && places === 0) return "Mi sa che stasera resti a casa.";
  if (nights === 0) return "Nessuna serata, ma ci sono altri posti.";
  return nights === 1 ? "Ho trovato 1 serata." : `Ho trovato ${nights} serate.`;
}

/** A note above the list when the run is not this week's real one. */
export function sourceNote(response: RunResponse): string | null {
  if (response.status !== "ready") return null;
  if (response.source === "sample")
    return "Questo è un esempio: le serate sono inventate.";
  if (response.source === "previous")
    return "Non sono riuscito a cercare: queste sono le serate trovate la settimana scorsa.";
  return null;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}
