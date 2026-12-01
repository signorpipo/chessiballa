// Builds the event cards from the kept findings. The code fills every field that is only
// copied or computed; the Formatter agent writes the texts.

import type { Certainty, DanceEvent, EventKind } from "../shared/event.js";
import { findProof, ownImage, urlsIn, type ReadPage } from "./checks.js";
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

const KINDS: string[] = ["dance", "cruising", "sauna", "bar"];
const CERTAINTIES: string[] = ["confirmed", "recurring", "unverified"];

/** A field's value, or null when the agent wrote that there is none. */
function known(value: string | undefined): string | null {
  return value && !/^(unknown|none|n\/a|-)\.?$/i.test(value) ? value : null;
}

/**
 * Name of the weekly night this event is an edition of: same evening and venue, and named in
 * the block. Agents tend to use the edition's title, which nobody knows.
 */
function weeklyName(
  block: string,
  date: string,
  weekly: DatedEvent[],
): string | null {
  const venue = fieldsOf(block).venue ?? "";
  const night = weekly.find(
    ({ date: evening, event }) =>
      evening === date &&
      sameName(event.venue, venue) &&
      !sameName(event.name, event.venue) &&
      plain(block).includes(plain(event.name)),
  );
  return night?.event.name ?? null;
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
  const name = weeklyName(finding.block, date, weekly) ?? fields.name;

  const times = isPlace
    ? { startsAt: date, endsAt: null, afterMidnight: false }
    : nightTimes(date, fields.start, fields.end);
  const venue = known(fields.venue) ?? name;
  const sources = urlsIn(fields.sources ?? "");
  const proof = findProof(finding, pages);
  const { certainty = "unverified", reason = "Da verificare." } =
    finding.verdict ?? {};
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
      (proof?.opened && links.find((url) => url === proof.url)) ||
      (sources[0] ?? ""),
    // Only a link the agents really reported.
    ticketUrl: ticket && links.includes(ticket) ? ticket : null,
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
        (sameName(event.venue, night.event.venue) ||
          sameName(event.name, night.event.name)),
    );
  return [...found, ...weekly.filter((night) => !isCovered(night))]
    .map(({ event }) => event)
    .sort((a, b) => (a.startsAt < b.startsAt ? -1 : 1));
}
