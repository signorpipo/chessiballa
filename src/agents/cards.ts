// Builds the event cards from the kept findings. The code fills every field that is only
// copied or computed; the Formatter agent writes the texts.

import type { Certainty, DanceEvent, EventKind } from "../shared/event.js";
import { findProof, urlsIn, type ReadPage } from "./checks.js";
import { isDate, nightTimes } from "./dates.js";
import { fieldsOf, type Finding } from "./review.js";
import { midnightNote, sameName, slug } from "./text.js";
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

const KINDS: string[] = ["dance", "cruising", "sauna", "bar"];
const CERTAINTIES: string[] = ["confirmed", "recurring", "unverified"];

/** A field's value, or null when the agent wrote that there is none. */
function known(value: string | undefined): string | null {
  return value && !/^(unknown|none|n\/a|-)\.?$/i.test(value) ? value : null;
}

/** The organiser's name without emoji or decorative Unicode letters. */
function cleanName(name: string): string {
  return name
    .normalize("NFKC")
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Card of one finding, or null if it has no name or no usable date. */
export function buildCard(
  finding: Finding,
  text: CardText | undefined,
  window: TimeWindow,
  pages: ReadPage[],
): DatedEvent | null {
  const fields = fieldsOf(finding.block);
  const isPlace = fields.place === "yes";
  const date = isDate(fields.date)
    ? fields.date
    : isPlace
      ? window.startDate
      : null;
  const name = cleanName(fields.name ?? "");
  if (!date || !name) return null;

  const times = isPlace
    ? { startsAt: date, endsAt: null, afterMidnight: false }
    : nightTimes(date, fields.start, fields.end);
  const venue = known(fields.venue) ?? name;
  const sources = urlsIn(fields.sources ?? "");
  const proof = findProof(finding, pages);
  const { certainty = "unverified", reason = "Da verificare." } =
    finding.verdict ?? {};
  const links = urlsIn(finding.block);
  const image = urlsIn(fields.image ?? "")[0] ?? null;
  const ticket = text?.ticketUrl ?? null;

  const event: DanceEvent = {
    id: slug(isPlace ? name : `${name} ${date}`),
    kind: (KINDS.includes(fields.kind ?? "")
      ? fields.kind
      : "dance") as EventKind,
    isPlace,
    openingHours: isPlace ? (text?.openingHours ?? null) : null,
    name,
    venue,
    address: known(fields.address),
    town: known(fields.town) ?? "Milano",
    startsAt: times.startsAt,
    endsAt: times.endsAt,
    price: text?.price ?? null,
    needsArcoCard:
      fields.arco_card === "yes"
        ? true
        : fields.arco_card === "no"
          ? false
          : null,
    description: text?.description || `${name}, ${venue}.`,
    imageUrl: image,
    // The page that proves the date, if it is one of the sources.
    sourceUrl:
      (proof && sources.find((url) => url === proof.url)) ?? sources[0] ?? "",
    // Only a link the agents really reported.
    ticketUrl: ticket && links.includes(ticket) ? ticket : null,
    certainty: (CERTAINTIES.includes(certainty)
      ? certainty
      : "unverified") as Certainty,
    certaintyNote: reason,
    details: {
      images: [],
      djs: text?.djs ?? [],
      performers: text?.performers ?? [],
      crowd: text?.crowd ?? [],
      music: text?.music ?? [],
      dressCode: text?.dressCode ?? null,
      notes: midnightNote(date, times, text?.notes ?? null),
    },
  };
  return { date, event };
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
