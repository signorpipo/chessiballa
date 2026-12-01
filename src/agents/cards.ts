// Builds the event cards from the kept findings. The code fills every field that is only
// copied or computed; the Formatter agent writes the texts.

import type { Certainty, DanceEvent, EventKind } from "../shared/event.js";
import {
  findProof,
  ownImage,
  ownUrl,
  urlsIn,
  type ReadPage,
} from "./checks.js";
import { isDate, nightTimes } from "./dates.js";
import { fieldsOf, type Finding } from "./review.js";
import { midnightNote, plain, sameName, slug } from "./text.js";
import type { TimeWindow } from "./time-window.js";
import type { DatedEvent } from "./weekly-nights.js";

/** What the Formatter returns; its schema is prompts/card-text-schema.json. */
export type CardText = {
  id: number;
  description: string;
  price: string | null;
  openingHours: string | null;
  ticketUrl: string | null;
  djs: string[];
  performers: string[];
  crowd: string[];
  music: string[];
  dressCode: string | null;
  notes: string | null;
};

// Contacts on the organisers' pages are often private people's.
const DATE = /\b[0-3]?\d[./-][01]?\d[./-]20\d{2}\b/g;
const EMAIL = /\S+@\S+\.\w/;
/** A foreign number ("+44 ..."), or an Italian one: mobiles start with 3, others with 0. */
const PHONE =
  /(?:\+|\b00)\d[\d .-]{7,}\d|(?<![\d:.,/-])(?:3\d{2}|0\d{1,3})(?:[ .-]?\d{2,8}){1,4}(?![\d:€/])/g;

function hasContact(text: string): boolean {
  const phones = text.replace(DATE, "").match(PHONE) ?? [];
  return (
    EMAIL.test(text) ||
    phones.some((phone) => phone.replace(/\D/g, "").length >= 8)
  );
}

/** The text without the sentences that hold a phone number or an email address. */
function withoutContacts(text: string): string {
  return text
    .split(/(?<=[.;!?])\s+/)
    .filter((sentence) => !hasContact(sentence))
    .join(" ");
}

function safeList(items: string[] = []): string[] {
  return items.filter((item) => !hasContact(item));
}

/**
 * What follows the first sentence repeats what the card already shows. A full stop after a
 * short word may be an abbreviation.
 */
function firstSentence(text: string): string {
  return text.split(/(?<=(?:\p{L}{4}|[\d)»"])[.!?])\s+(?=\p{Lu})/u)[0] ?? "";
}

const NO_PRICE =
  /^(?:(?:prezzo )?non (?:indicat|disponibil|not[oi]\b|specificat|dichiarat|pubblicat|trovat)|n\.?d\b|unknown|none|sconosciut|da verificare)/i;

/** A price, or null if the text only says that there isn't one. */
function knownPrice(price: string | null | undefined): string | null {
  return price && !hasContact(price) && !NO_PRICE.test(price) ? price : null;
}

/** Pages that list many events: not a link to this one's tickets. */
const EVENT_LIST =
  /^https:\/\/(www\.)?(ticketnation\.it\/\w+\/?$|xceed\.me\/\w+\/\w+\/(events|club\/)|patroc\.com|arco\.lgbt|gaytravel4u\.com|t\.me)/;

const KINDS: string[] = ["dance", "cruising", "sauna", "bar"];
const CERTAINTIES: string[] = ["confirmed", "recurring", "unverified"];

/** A field's value, or null when the agent wrote that there is none. */
function known(value: string | undefined): string | null {
  return value && !/^(unknown|none|n\/a|-)\.?$/i.test(value) ? value : null;
}

/** Letters and digits only: "REBEL NIGHT" and "RebelNight" are the same. */
function compact(text: string): string {
  return slug(text).replaceAll("-", "");
}

/**
 * True if an event at a weekly night's venue is that night, going by the time. A night that
 * starts after midnight often follows another event, so there it must be within an hour.
 */
function isAtSameTime(startsAt: string, night: DanceEvent): boolean {
  if (!startsAt.includes("T")) return true;
  const hours =
    Math.abs(Date.parse(`${startsAt}Z`) - Date.parse(`${night.startsAt}Z`)) /
    3_600_000;
  return hours <= (Number(night.startsAt.slice(11, 13)) < 6 ? 1 : 3);
}

/**
 * The weekly night this event is an edition of: same evening, venue and time, and named in
 * the block. Agents tend to use the edition's title, which nobody knows. A night called like
 * its venue must be in the event's own name, since the venue is always in the block.
 */
function weeklyNight(
  block: string,
  date: string,
  startsAt: string,
  weekly: DatedEvent[],
): DanceEvent | null {
  const { name = "", venue = "" } = fieldsOf(block);
  const night = weekly.find(
    ({ date: evening, event }) =>
      evening === date &&
      sameName(event.venue, venue) &&
      isAtSameTime(startsAt, event) &&
      compact(sameName(event.name, event.venue) ? name : block).includes(
        compact(event.name),
      ),
  );
  return night?.event ?? null;
}

const ACRONYMS = new Set(
  "vip nye dj xl xxl lgbt lgbtq lgbtqi lgbtqia bdsm uk usa cox".split(" "),
);

/** "TOILET ANGELS" as "Toilet Angels"; short names and acronyms stay as they are. */
function withoutCapitals(name: string): string {
  if (name !== name.toUpperCase() || !/\p{L}{4}.*\s|\s.*\p{L}{4}/u.test(name))
    return name;
  return name.replace(/\p{L}+/gu, (word) =>
    ACRONYMS.has(plain(word)) || /^xx/i.test(word)
      ? word
      : word[0] + word.slice(1).toLowerCase(),
  );
}

/** The image the agent gave, unless it wrote doubts ("flyer of another edition"). */
function reportedImage(field = ""): string | null {
  const comment = field
    .replace(/\[[^\]]*\]/g, "")
    .replace(/https:\/\/[^\s)]+/g, "");
  return /\p{L}/u.test(comment) ? null : (urlsIn(field)[0] ?? null);
}

/** Card of one finding, or null if it has no name or no usable date. */
export function buildCard(
  finding: Finding,
  text: CardText | undefined,
  window: TimeWindow,
  pages: ReadPage[],
  weekly: DatedEvent[] = [],
): DatedEvent | null {
  const fields = fieldsOf(finding.block);
  const isPlace = fields.place === "yes";
  const date = isDate(fields.date)
    ? fields.date
    : isPlace
      ? window.startDate
      : null;
  if (!date || !fields.name) return null;

  const times = isPlace
    ? { startsAt: date, endsAt: null, afterMidnight: false }
    : nightTimes(date, fields.start, fields.end);
  const night = isPlace
    ? null
    : weeklyNight(finding.block, date, times.startsAt, weekly);
  const name = night?.name ?? withoutCapitals(fields.name);
  const venue = known(fields.venue) ?? name;
  const sources = urlsIn(fields.sources ?? "");
  const proof = findProof(finding, pages);
  let { certainty = "unverified", reason = "Da verificare." } =
    finding.verdict ?? {};
  if (night && certainty === "unverified") {
    certainty = night.certainty;
    reason = night.certaintyNote;
  }
  const links = urlsIn(finding.block);
  const image = reportedImage(fields.image) ?? ownImage(finding, pages);
  const ticket = text?.ticketUrl ?? null;

  const event: DanceEvent = {
    id: slug(isPlace ? name : `${name} ${date}`),
    kind: (KINDS.includes(fields.kind ?? "")
      ? fields.kind
      : "dance") as EventKind,
    isPlace,
    openingHours: isPlace
      ? withoutContacts(text?.openingHours ?? "") || null
      : null,
    name,
    venue,
    address: known(fields.address),
    town: known(fields.town) ?? "Milano",
    startsAt: times.startsAt,
    endsAt: times.endsAt,
    price: knownPrice(text?.price),
    needsArcoCard:
      fields.arco_card === "yes"
        ? true
        : fields.arco_card === "no"
          ? false
          : null,
    description:
      withoutContacts(text?.description ?? "") || `${name}, ${venue}.`,
    imageUrl: image,
    // The page that proves the date, if the agents named it.
    sourceUrl:
      (ownUrl(finding, pages) ??
        (proof?.opened && links.find((url) => url === proof.url))) ||
      (sources[0] ?? ""),
    // Only a link the agents really reported, and not one of the lists of events.
    ticketUrl:
      ticket && links.includes(ticket) && !EVENT_LIST.test(ticket)
        ? ticket
        : null,
    certainty: (CERTAINTIES.includes(certainty)
      ? certainty
      : "unverified") as Certainty,
    certaintyNote: firstSentence(withoutContacts(reason)) || "Da verificare.",
    details: {
      images: [],
      djs: safeList(text?.djs),
      performers: safeList(text?.performers),
      crowd: safeList(text?.crowd),
      music: safeList(text?.music),
      dressCode: withoutContacts(text?.dressCode ?? "") || null,
      notes: midnightNote(
        date,
        times,
        [
          fields.usual_start && "Orario abituale.",
          withoutContacts(text?.notes ?? ""),
        ]
          .filter(Boolean)
          .join(" ") || null,
      ),
    },
  };
  return { date, event };
}

/** Two events may have the same name on the same evening, at different venues. */
export function withUniqueIds(events: DanceEvent[]): DanceEvent[] {
  const taken = new Set<string>();
  return events.map((event) => {
    const withVenue = `${event.id}-${slug(event.venue)}`;
    let id = taken.has(event.id) ? withVenue : event.id;
    for (let n = 2; taken.has(id); n++) id = `${withVenue}-${n}`;
    taken.add(id);
    return { ...event, id };
  });
}

/** Adds the weekly nights, except where the agents found that evening's own edition. */
export function withWeekly(
  found: DatedEvent[],
  weekly: DatedEvent[],
): DanceEvent[] {
  const isCovered = (night: DatedEvent) =>
    found.some(
      ({ date, event }) =>
        !event.isPlace &&
        date === night.date &&
        (sameName(event.name, night.event.name) ||
          (sameName(event.venue, night.event.venue) &&
            isAtSameTime(event.startsAt, night.event))),
    );
  return [...found, ...weekly.filter((night) => !isCovered(night))]
    .map(({ event }) => event)
    .sort((a, b) => (a.startsAt < b.startsAt ? -1 : 1));
}
