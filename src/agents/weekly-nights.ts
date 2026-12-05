// Nights that happen every week with the same details. The code adds one card per week,
// so the agents only report what is different: a dated edition, or a closure.
// Checked by hand on 2026-12-01; links and organisers on 2026-12-04.

import type { DanceEvent, EventLink } from "../shared/event.js";
import { addDays, isInWindow, nightTimes, weekdayOf } from "./dates.js";
import { fixedCard, type KnownCardName } from "./membership-cards.js";
import { UNKNOWN_SIGNUP, type SignupFields } from "./signup.js";
import { midnightNote, slug } from "./text.js";
import type { TimeWindow } from "./time-window.js";

type WeeklyNight = {
  name: string;
  venue: string;
  address: string;
  town: string;
  /** Evening the night belongs to: 0 = Sunday, 6 = Saturday. */
  weekday: number;
  start: string;
  end: string | null;
  price: string | null;
  /** The card needed to enter; false if open to all, null if we don't know. */
  card: KnownCardName | false | null;
  /** Guest list or sign-up, only where a source says; unknown if left out. */
  signup?: SignupFields;
  description: string;
  music: string[];
  dressCode?: string;
  notes?: string;
  sourceUrl: string;
  /** Profiles and sites of the night, its organiser or its venue. */
  links?: EventLink[];
  /** Who runs the night, when it isn't the venue. */
  organizer?: string;
  certaintyNote: string;
  /** Announced closures. */
  closedOn?: string[];
};

const WEEKLY_NIGHTS: WeeklyNight[] = [
  {
    name: "Armani/Privé",
    venue: "Armani/Privé",
    address: "Via Gastone Pisoni 3, Milano",
    town: "Milano",
    weekday: 4,
    start: "23:30",
    end: "03:00",
    price: null,
    card: false,
    // Instagram @alvarieta (the Thursday's organiser), 2026-12-04: "Accrediti in bio",
    // and the bio links to the club's Linktree, where the form appears before the night.
    signup: {
      signup: "optional",
      signupUrl: "https://linktr.ee/armanipriveclub",
      signupNote:
        "Gli accrediti si fanno online dal Linktree del club, di solito nei giorni prima della serata.",
    },
    description:
      "Il giovedì dell'Armani/Privé è una serata mista ed elegante, per abitudine molto frequentata dai gay.",
    music: [],
    dressCode: "elegante",
    notes: "Selezione all'ingresso, maggiorenni.",
    sourceUrl:
      "https://locations.armani.com/it/restaurants-cafes-and-clubs/italia/armani-priv%C3%A9-club-milano",
    certaintyNote: "Di solito c'è ogni giovedì, data non verificata.",
    // Instagram @alvarieta, 2026-12-04; its bio links to the club's Linktree.
    links: [
      { kind: "instagram", url: "https://www.instagram.com/alvarieta/" },
      { kind: "website", url: "https://linktr.ee/armanipriveclub" },
    ],
    organizer: "Al Varietà",
    // From Armani's page, read by hand.
    closedOn: [
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-30",
      "2027-01-01",
      "2027-01-02",
      "2027-01-06",
      "2027-01-07",
    ],
  },
  {
    name: "One Way",
    venue: "One Way",
    address: "Via Felice Cavallotti 204, Sesto San Giovanni",
    town: "Sesto San Giovanni",
    weekday: 6,
    start: "23:00",
    end: null,
    price: null,
    card: "ARCO",
    description: "Discoteca gay di Sesto: serate a tema, pop e drag.",
    music: ["pop"],
    sourceUrl: "https://www.arco.lgbt/en/club/one-way/",
    certaintyNote: "Di solito c'è ogni sabato, data non verificata.",
  },
  {
    name: "Botox Matinée",
    venue: "Circolo Botulino",
    address: "Via Plezzo 16, Milano",
    town: "Milano",
    weekday: 6,
    start: "23:55",
    end: "09:00",
    price: null,
    card: "ARCO",
    description: "Afterhour gay fino alle nove di domenica mattina.",
    music: ["tech house", "house"],
    sourceUrl: "https://www.botoxmatinee.com/",
    links: [{ kind: "website", url: "https://www.botoxmatinee.com/" }],
    certaintyNote: "Di solito c'è ogni sabato, data non verificata.",
  },
  {
    name: "Contatto",
    venue: "Contatto",
    address: "Corso Sempione 76, Milano",
    town: "Milano",
    weekday: 6,
    start: "23:30",
    end: "05:00",
    price: "circa 15 € più tessera",
    card: "ARCO",
    description: "Storico club gay di corso Sempione, riservato ai soci.",
    music: [],
    notes: "Il programma è solo su Instagram: @contatto.club.",
    sourceUrl: "https://www.arco.lgbt/en/club/contatto/",
    certaintyNote: "Di solito c'è ogni sabato, data non verificata.",
  },
  {
    name: "RebelNight",
    venue: "Q Club",
    address: "Via Padova 21, Milano",
    town: "Milano",
    weekday: 6,
    start: "00:00",
    end: "05:00",
    price: "20 € con 1 drink",
    card: null,
    // Instagram @rebelnight_milano, post for 21 Nov 2026: "NO liste".
    signup: { signup: "no", signupUrl: null, signupNote: null },
    description:
      "Festa gay e lesbica su due sale: pop in una, reggaeton e hip hop nell'altra.",
    music: ["pop", "reggaeton", "hip hop"],
    sourceUrl: "https://www.queereventsmilano.com/rebel-night",
    // Instagram @rebelnight_milano, 2026-12-04; Q Club's Linktree is in the seed list.
    links: [
      {
        kind: "instagram",
        url: "https://www.instagram.com/rebelnight_milano/",
      },
      { kind: "website", url: "https://linktr.ee/qclubmilano" },
    ],
    certaintyNote: "Di solito c'è ogni sabato, data non verificata.",
  },
  {
    name: "Il Borgo delle Perse",
    venue: "The Beach",
    address: "Via Arcangelo Corelli 62, Milano",
    town: "Milano",
    weekday: 0,
    start: "19:30",
    end: "02:00",
    price: "gratis",
    card: false,
    // The Beach's home page has a GUESTLIST button per Sunday; its form says staff confirm
    // on WhatsApp. "Nessun obbligo di prenotazione" for the aperitivo.
    signup: {
      signup: "optional",
      signupUrl: "https://www.thebeachmilano.it/",
      signupNote:
        "Ci si può mettere in lista dal sito (GUESTLIST della domenica); per l'aperitivo non serve prenotare.",
    },
    description:
      "Domenica queer: aperitivo e poi festa con DJ set, drag e karaoke.",
    music: [],
    notes: "Aperitivo dalle 19:30, festa dalle 22.",
    // Run by the people of Lecco Milano (places.ts); The Beach's own Instagram and site.
    links: [
      { kind: "instagram", url: "https://www.instagram.com/leccomilano/" },
      {
        kind: "instagram",
        url: "https://www.instagram.com/thebeachclubmilano/",
      },
      { kind: "website", url: "https://www.thebeachmilano.it/" },
    ],
    organizer: "Lecco Milano",
    sourceUrl: "https://www.thebeachmilano.it/",
    certaintyNote: "Di solito c'è ogni domenica, data non verificata.",
  },
];

/** A card, with the evening it belongs to. */
export type DatedEvent = { date: string; event: DanceEvent };

/** The weekly nights that fall in the window. */
export function weeklyNights(window: TimeWindow): DatedEvent[] {
  const found: DatedEvent[] = [];
  // Yesterday too: its night may still be going on.
  let date = addDays(window.startDate, -1);
  for (; date <= window.endDate; date = addDays(date, 1)) {
    for (const night of WEEKLY_NIGHTS) {
      if (night.weekday !== weekdayOf(date) || night.closedOn?.includes(date))
        continue;
      const times = nightTimes(date, night.start, night.end);
      if (!isInWindow(date, times, window)) continue;
      const event: DanceEvent = {
        id: slug(`${night.name} ${date}`),
        kind: "dance",
        isPlace: false,
        openingHours: null,
        name: night.name,
        venue: night.venue,
        address: night.address,
        town: night.town,
        startsAt: times.startsAt,
        endsAt: times.endsAt,
        price: night.price,
        ...fixedCard(night.card),
        ...(night.signup ?? UNKNOWN_SIGNUP),
        description: night.description,
        imageUrl: null,
        sourceUrl: night.sourceUrl,
        ticketUrl: null,
        links: night.links ?? [],
        lastEntry: null,
        organizer: night.organizer ?? null,
        certainty: "recurring",
        certaintyNote: night.certaintyNote,
        details: {
          images: [],
          djs: [],
          performers: [],
          crowd: [],
          music: night.music,
          dressCode: night.dressCode ?? null,
          notes: midnightNote(date, times, night.notes ?? null),
        },
      };
      found.push({ date, event });
    }
  }
  return found;
}

/** One line per night, for the agents. */
export function describeWeekly(nights: DatedEvent[]): string {
  return nights
    .map(
      ({ date, event }) =>
        `- ${event.name} | ${date} | ${event.venue}, ${event.address} | ${event.startsAt.slice(11)}`,
    )
    .join("\n");
}
