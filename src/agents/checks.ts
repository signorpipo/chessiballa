// Checks on the Researcher's events that need no judgement: the time window, the proof of
// the date on the pages really read, duplicates, and links. The Reviewer sees the results
// and spends its time on what does need judgement.

import type { DanceEvent } from "../shared/event.js";
import { addDays, isDate, isInWindow, nightTimes } from "./dates.js";
import { leadsToPublicHost } from "./public-url.js";
import { fieldsOf, type Finding } from "./review.js";
import { plain, sameName, slug } from "./text.js";
import type { TimeWindow } from "./time-window.js";

/** Text an agent had in front of it. */
export type ReadPage = {
  url: string;
  text: string;
  /** False for a search result, where only the title was seen. */
  opened: boolean;
  /** Set when our code, not an agent, opened a page named for an event. */
  eventPage?: {
    title: string | null;
    /** The image the page shows when shared (og:image). */
    image: string | null;
  };
  /** An event page our code followed from a listing and gave to the Researcher. */
  shownToResearcher?: boolean;
};

// --- Time window ---

/**
 * Why an event can't be shown in this window (Italian, for the live log), or null.
 * Before the review, a date that may just be the wrong side of midnight is let through.
 */
export function windowProblem(
  finding: Finding,
  window: TimeWindow,
  beforeReview: boolean,
): string | null {
  const { name = "evento", date, place, start, end } = fieldsOf(finding.block);
  if (place === "yes") return null;
  // A missing or odd date is left to the Reviewer, who can correct it.
  if (!isDate(date)) return null;
  if (beforeReview && isMaybeLastNight(finding, window)) return null;
  return isInWindow(date, nightTimes(date, start, end), window)
    ? null
    : `Scartata ${name}: fuori dal periodo (${date})`;
}

/** Dated the day after the window but starting after midnight: maybe the last evening's. */
function isMaybeLastNight(finding: Finding, window: TimeWindow): boolean {
  const { date, start } = fieldsOf(finding.block);
  return (
    date === addDays(window.endDate, 1) && nightTimes(date, start).afterMidnight
  );
}

// --- Proof of the date ---

const MONTHS = [
  "gen(?:naio)?|jan(?:uary)?",
  "feb(?:braio|ruary)?",
  "mar(?:zo|ch)?",
  "apr(?:ile|il)?",
  "mag(?:gio)?|may",
  "giu(?:gno)?|june?",
  "lug(?:lio)?|july?",
  "ago(?:sto)?|aug(?:ust)?",
  // Not "set": "5 set" may be about DJ sets.
  "sett(?:embre)?|sept?(?:ember)?",
  "ott(?:obre)?|oct(?:ober)?",
  "nov(?:embre|ember)?",
  "dic(?:embre)?|dec(?:ember)?",
];
/** Long forms, then the two letters used as in "VE4" (no space). */
const WEEKDAYS: [string, string][] = [
  ["dom(?:enica)?|sun(?:day)?", "do"],
  ["lun(?:edi)?|mon(?:day)?", "lu"],
  ["mar(?:tedi)?|tue(?:sday)?", "ma"],
  ["mer(?:coledi)?|wed(?:nesday)?", "me"],
  ["gio(?:vedi)?|thu(?:rsday)?", "gi"],
  ["ven(?:erdi)?|fri(?:day)?", "ve"],
  ["sab(?:ato)?|sat(?:urday)?", "sa"],
];
// Words that say nothing about which night it is.
const GENERIC = new Set(
  "milan milano night notte party club serata gay queer disco event the and con del della italia italy lunedi martedi mercoledi giovedi venerdi sabato domenica monday tuesday wednesday thursday friday saturday sunday".split(
    " ",
  ),
);
/** The date and the name must be this close on the page (in characters). */
const MAX_DISTANCE = 600;

/** Ways a page may write a date, in Italian or English. */
function datePattern(date: string): RegExp {
  const [year, month, day] = date.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const d = `0?${day}`;
  const m = `0?${month}`;
  const months = MONTHS[month - 1]!;
  const [weekday, letters] = WEEKDAYS[new Date(`${date}T00:00Z`).getUTCDay()]!;
  return new RegExp(
    [
      // Not "[2026-12-05...]", which is when a Telegram post was written.
      `(?<!\\[)\\b${date}`,
      `\\b${d}[/.-]${m}(?:[/.-](?:${year}|${year % 100}))?\\b(?![/.-]\\d)`,
      // "5 dicembre", "4 e 5 dicembre" and "4-5 dic"
      `\\b${d}(?:st|nd|rd|th)?\\b[^\\n\\d]{0,4}(?:\\d{1,2}[^\\n\\d]{0,2})?\\b(?:${months})\\b`,
      `\\b(?:${months})\\.?\\s{1,2}${d}\\b`,
      // "ve4", "venerdi 4", "fri 4"
      `\\b(?:${weekday})\\.?,?\\s{0,2}${d}\\b`,
      `\\b${letters}${d}\\b`,
    ].join("|"),
    "g",
  );
}

/** Words that tell which night it is; all of the name's words if they are all generic. */
function nameWords(name: string): { words: string[]; telling: boolean } {
  const words = [...new Set(plain(name).match(/[a-z0-9]{2,}/g) ?? [])];
  const telling = words.filter((w) => w.length >= 4 && !GENERIC.has(w));
  return telling.length > 0
    ? { words: telling, telling: true }
    : { words, telling: false };
}

type Proof = { url: string; quote: string; opened: boolean };

/** Where a page shows the event's date near its name, or null. */
export function findProof(finding: Finding, pages: ReadPage[]): Proof | null {
  const { name = "", date, start } = fieldsOf(finding.block);
  if (!isDate(date)) return null;
  const { words: wanted, telling } = nameWords(name);
  if (wanted.length === 0) return null;
  // Half of the name's words must be near the date: one common word is not enough.
  // A name made only of short or generic words needs two, if it has them.
  const needed = Math.max(
    Math.ceil(wanted.length / 2),
    Math.min(telling ? 1 : 2, wanted.length),
  );
  const dates = nightTimes(date, start).afterMidnight
    ? [date, addDays(date, 1)]
    : [date];
  const ownUrls = new Set(urlsIn(finding.block).map(sameUrl));

  let best: { proof: Proof; rank: number[] } | null = null;
  for (const page of pages) {
    const text = plain(page.text);
    const positions = wanted.map((word) =>
      [...text.matchAll(wordPattern(word))].map((m) => m.index),
    );
    for (const match of dates.flatMap((day) => [
      ...text.matchAll(datePattern(day)),
    ])) {
      const distances = positions
        .map((at) => Math.min(...at.map((p) => Math.abs(p - match.index))))
        .filter((distance) => distance <= MAX_DISTANCE);
      if (distances.length < needed) continue;
      // Best first: an opened page, one of the event's own sources, more words, closer.
      const rank = [
        Number(page.opened),
        Number(ownUrls.has(sameUrl(page.url))),
        distances.length,
        -Math.max(...distances),
      ];
      if (best && compareRanks(rank, best.rank) <= 0) continue;
      const quote = text
        .slice(Math.max(0, match.index - 80), match.index + 120)
        .replace(/\s+/g, " ")
        .trim();
      best = { proof: { url: page.url, quote, opened: page.opened }, rank };
    }
  }
  return best?.proof ?? null;
}

/** Also matches a word written apart: "rebelnight" in "Rebel Night". */
function wordPattern(word: string): RegExp {
  return new RegExp(`\\b${[...word].join("[ -]?")}\\b`, "g");
}

function compareRanks(a: number[], b: number[]): number {
  const index = a.findIndex((value, i) => value !== b[i]);
  return index === -1 ? 0 : a[index]! - b[index]!;
}

// --- The event's own page ---

/**
 * Pages about this event only: named in its block, with the event's name in their title.
 * Home pages and the known pages are about a whole venue or organiser, so they don't count.
 */
export function ownPages(finding: Finding, pages: ReadPage[]): ReadPage[] {
  const { words } = nameWords(fieldsOf(finding.block).name ?? "");
  const urls = new Set(urlsIn(finding.block).map(sameUrl));
  return pages.filter(({ url, eventPage }) => {
    if (
      !eventPage?.title ||
      !urls.has(sameUrl(url)) ||
      !new URL(url).pathname.slice(1)
    )
      return false;
    const text = plain(eventPage.title);
    const hits = words.filter((word) => wordPattern(word).test(text)).length;
    return hits > 0 && hits >= words.length / 2;
  });
}

/** Image of the event's own page, or null. */
export function ownImage(finding: Finding, pages: ReadPage[]): string | null {
  const images = ownPages(finding, pages).map((page) => page.eventPage?.image);
  return images.find((image) => image) ?? null;
}

/** Address of the event's own page, if that page shows the date. */
export function ownUrl(finding: Finding, pages: ReadPage[]): string | null {
  const own = ownPages(finding, pages);
  return own.find((page) => findProof(finding, [page]))?.url ?? null;
}

/** Pages that list many events: not a link to this one's tickets. */
export const EVENT_LIST =
  /^https:\/\/(www\.)?(ticketnation\.it\/\w+\/?$|xceed\.me\/\w+\/\w+\/(events|club\/)|patroc\.com|arco\.lgbt|gaytravel4u\.com|t\.me)/;

const MAX_OWN_LINKS = 2;
/** A date this close to a link is about it (in characters). */
const LINK_DATE_DISTANCE = 120;
/** Social, chat and map links, and files: not a page about an event. */
export const NOT_A_PAGE =
  /^https:\/\/([\w-]+\.)*(instagram|facebook|whatsapp|twitter|x|tiktok|youtube|spotify|google)\.com\/|^https:\/\/([\w-]+\.)*goo\.gl\/|^https:\/\/(www\.)?(t|wa|telegram)\.me\/|\.(jpe?g|png|webp|gif|avif|pdf)\b/i;

/** Dates written in an address, as YYYY-MM-DD. */
function datesInAddress(path: string): string[] {
  const yearFirst = path.matchAll(
    /(?<!\d)(20\d{2})([-/._]?)(\d{2})\2(\d{2})(?!\d)/g,
  );
  const dayFirst = path.matchAll(
    /(?<!\d)(\d{1,2})[-/._](\d{1,2})[-/._](20\d{2})(?!\d)/g,
  );
  return [
    ...[...yearFirst].map(([, y, , m, d]) => `${y}-${m}-${d}`),
    ...[...dayFirst].map(
      ([, d, m, y]) => `${y}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`,
    ),
  ].filter(isDate);
}

/**
 * Links on the pages read that lead to this event's own page. The address has the date and
 * half of the name; or all of the name, with the date next to it; or only words of the name,
 * on a line that starts with the date ("VE4 THE ORIGINAL https://...").
 */
export function ownLinks(finding: Finding, pages: ReadPage[]): string[] {
  const { name = "", date } = fieldsOf(finding.block);
  const { words, telling } = nameWords(name);
  if (!isDate(date) || !telling) return [];
  const nameParts = new Set(slug(name).split("-"));
  const named = new Set(urlsIn(finding.block).map(sameUrl));
  const dated = new Map<string, string>();
  const undated = new Map<string, string>();

  for (const { text } of pages) {
    for (const match of text.matchAll(/https:\/\/[^\s)>"|]+/g)) {
      const url = urlsIn(match[0])[0]!;
      if (NOT_A_PAGE.test(url) || named.has(sameUrl(url)) || !URL.canParse(url))
        continue;
      const path = plain(new URL(url).pathname);
      const address = path.replaceAll("_", "-");
      const hits = words.filter((word) => wordPattern(word).test(address));
      if (hits.length === 0) continue;
      const dates = datesInAddress(path);
      if (dates.includes(date)) {
        if (hits.length >= words.length / 2) dated.set(sameUrl(url), url);
        continue;
      }
      const years = address.match(/(?<!\d)20\d{2}(?!\d)/g) ?? [];
      if (dates.length > 0 || years.some((year) => !date.startsWith(year)))
        continue;

      const before = text.slice(0, match.index);
      const line = before.slice(before.lastIndexOf("\n") + 1);
      const end = match.index + match[0].length;
      const around = `${before.slice(-LINK_DATE_DISTANCE)} ${text.slice(end, end + LINK_DATE_DISTANCE)}`;
      const segments = address.split("/").filter(Boolean);
      const lastParts = (segments.at(-1) ?? "")
        .split("-")
        .filter((part) => !/^\d*$/.test(part));
      const isPart =
        segments.length > 1 && lastParts.every((part) => nameParts.has(part));
      if (
        (hits.length === words.length &&
          datePattern(date).test(plain(around))) ||
        (isPart && datePattern(date).test(plain(line)))
      )
        undated.set(sameUrl(url), url);
    }
  }
  return [...dated.values(), ...undated.values()].slice(0, MAX_OWN_LINKS);
}

const AUDIENCE = /\b(?:gay|queer|lgbt\w*|bears?|drag)\b/;

/** What the event's own page says about its audience, or null. */
function audienceQuote(finding: Finding, pages: ReadPage[]): string | null {
  for (const { text } of ownPages(finding, pages)) {
    const match = AUDIENCE.exec(plain(text));
    if (match)
      return plain(text)
        .slice(Math.max(0, match.index - 100), match.index + 100)
        .replace(/\s+/g, " ")
        .trim();
  }
  return null;
}

// --- Notes for the Reviewer ---

export function urlsIn(text: string): string[] {
  return (text.match(/https:\/\/[^\s)>"|]+/g) ?? []).map((url) =>
    url.replace(/[.,;]+$/, ""),
  );
}

export function sameUrl(url: string): string {
  return url
    .replace(/^https:\/\/(www\.)?/, "")
    .replace(/#.*$/, "")
    .replace(/\/$/, "");
}

/** What the code found about each event, one line per fact, by event number. */
export function checkFindings(
  findings: Finding[],
  pages: ReadPage[],
  window: TimeWindow,
): Map<number, string[]> {
  // Only what the agents had in front of them: they can't claim pages read by our code.
  const opened = new Set(
    pages
      .filter(
        (page) => page.opened && (!page.eventPage || page.shownToResearcher),
      )
      .map((page) => sameUrl(page.url)),
  );
  const results = new Map<number, string[]>();
  for (const finding of findings) {
    const fields = fieldsOf(finding.block);
    const notes: string[] = [];
    if (fields.place !== "yes") {
      if (!isDate(fields.date)) notes.push("the date is missing or not valid");
      if (isMaybeLastNight(finding, window))
        notes.push(
          `the date is just after the window: if this is the night of ${window.endDate}, correct the date, or the code will drop it`,
        );
      const proof = findProof(finding, pages);
      notes.push(
        proof
          ? `date near the name ${proof.opened ? "on" : "in a search result for"} ${proof.url}: "${proof.quote}"`
          : "no page read in this run shows this date near the name",
      );
      const audience = audienceQuote(finding, pages);
      if (audience) notes.push(`its own page says: "${audience}"`);
      const twins = findings.filter(
        (other) => other.id !== finding.id && sameNight(finding, other),
      );
      for (const twin of twins)
        notes.push(`same venue and evening as [${twin.id}]`);
    }
    const unopened = urlsIn(fields.checked ?? "").filter(
      (url) => !opened.has(sameUrl(url)),
    );
    for (const url of unopened)
      notes.push(`listed in "checked" but not opened: ${url}`);
    results.set(finding.id, notes);
  }
  return results;
}

function sameNight(a: Finding, b: Finding): boolean {
  const first = fieldsOf(a.block);
  const second = fieldsOf(b.block);
  return (
    !!first.venue &&
    !!second.venue &&
    first.place !== "yes" &&
    second.place !== "yes" &&
    first.date === second.date &&
    sameName(first.venue, second.venue)
  );
}

/** `confirmed` needs the date on a page or search result seen in this run. */
export function requireProof(finding: Finding, pages: ReadPage[]): Finding {
  const { evidence, place } = fieldsOf(finding.block);
  if (
    finding.verdict?.certainty !== "confirmed" ||
    place === "yes" ||
    findProof(finding, pages)
  )
    return finding;
  return {
    ...finding,
    verdict: {
      certainty: evidence === "usual" ? "recurring" : "unverified",
      reason: "Data non trovata sulle pagine consultate.",
    },
  };
}

// --- Links ---

const LINK_TIMEOUT_MS = 8_000;

type LinkState = "ok" | "broken" | "unknown";

/**
 * Opens a link. Only clear failures count as broken: sites that block bots or are slow
 * stay `unknown`. Addresses that aren't public are refused, since the URLs come from the
 * model, and redirects are not followed.
 */
async function linkState(url: string, image: boolean): Promise<LinkState> {
  try {
    const signal = AbortSignal.timeout(LINK_TIMEOUT_MS);
    if (!(await leadsToPublicHost(url, signal))) return "broken";
    const response = await fetch(url, {
      redirect: "manual",
      signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; event-reader)" },
    });
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) return "broken";
    const type = response.headers.get("content-type") ?? "";
    if (image && response.ok && !type.startsWith("image/")) return "broken";
    return response.ok ? "ok" : "unknown";
  } catch {
    return "unknown";
  }
}

/** Removes broken links; a broken source is replaced by the next one that works. */
export async function dropBrokenLinks(
  event: DanceEvent,
  otherSources: string[],
): Promise<DanceEvent> {
  const isBroken = async (url: string | null, image = false) =>
    url !== null && (await linkState(url, image)) === "broken";
  const [sourceBroken, ticketBroken, signupBroken, imageBroken] =
    await Promise.all([
      isBroken(event.sourceUrl || null),
      isBroken(event.ticketUrl),
      isBroken(event.signupUrl),
      isBroken(event.imageUrl, true),
    ]);
  let sourceUrl = sourceBroken ? "" : event.sourceUrl;
  for (const url of sourceBroken ? otherSources : []) {
    if (url !== event.sourceUrl && !(await isBroken(url))) {
      sourceUrl = url;
      break;
    }
  }
  return {
    ...event,
    sourceUrl,
    ticketUrl: ticketBroken ? null : event.ticketUrl,
    signupUrl: signupBroken ? null : event.signupUrl,
    imageUrl: imageBroken ? null : event.imageUrl,
  };
}
