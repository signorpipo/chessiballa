// Places with regular opening hours (saunas, bars, cruising clubs, a disco bar). They are
// the same every week, so the code adds them to every run instead of having three agents
// copy them. The agents only look for nights and for places that are not listed here.
//
// Hours come from each venue, its ARCO page or Google Maps, checked by hand on 2026-12-01.
// Where they disagree, the venue or ARCO comes first. Links are the venues' own Instagram
// pages and sites given here, plus Hot Dog's Telegram channel (2026-12-05).

import type { DanceEvent, EventLink } from "../shared/event.js";
import { fixedCard, type KnownCardName } from "./membership-cards.js";
import { UNKNOWN_SIGNUP } from "./signup.js";
import { slug } from "./text.js";

type Place = Pick<
  DanceEvent,
  "name" | "kind" | "address" | "openingHours" | "description" | "sourceUrl"
> & {
  /** The card needed to enter; false if open to all, null if we don't know. */
  card: KnownCardName | false | null;
  price?: string;
  notes?: string;
  certainty?: DanceEvent["certainty"];
  certaintyNote?: string;
  /** Profiles and site, from the venue's own pages (see `EventLink`). */
  links?: EventLink[];
};

const PLACES: Place[] = [
  {
    name: "Afterline",
    kind: "dance",
    address: "Via Sammartini 25, Milano",
    openingHours: "Mer, gio e dom 21:30-02, ven-sab 21:30-04",
    card: false,
    price: "ven e sab ingresso gratis, drink e guardaroba 7 € prima delle 23",
    description:
      "Disco bar dove si balla: Sexy Bar il giovedì, DJ e go-go il venerdì, discobar il sabato.",
    notes: "Il giovedì si entra con 5 €, drink incluso.",
    sourceUrl: "https://www.afterline.it/le-iniziative-del-mese/",
    links: [{ kind: "website", url: "https://www.afterline.it/" }],
  },
  {
    name: "Hot Dog Club",
    kind: "cruising",
    address: "Via Oropa 3, Milano",
    openingHours: "Mar-mer 21-02, gio-sab 21-04",
    card: "ARCO",
    description:
      "Cruising club con una serata diversa ogni giorno, dal Labyrinth Mask al Naked & Underwear.",
    notes:
      "Martedì Labyrinth Mask, mercoledì serata sauna, giovedì Naked & Underwear, venerdì e sabato secondo il programma. Aperto il lunedì solo nei prefestivi.",
    sourceUrl: "https://www.hotdogclubmilano.it/eventi-serate/",
    links: [
      { kind: "telegram", url: "https://t.me/hotdogclubmilano" },
      { kind: "website", url: "https://www.hotdogclubmilano.it/" },
    ],
  },
  {
    name: "Depot",
    kind: "cruising",
    address: "Via dei Valtorta 19, Milano",
    openingHours: "Mar 21-02, gio 22-02, ven-sab 22-04, dom 15-21",
    card: "ARCO",
    description: "Cruising club leather con serate a tema.",
    notes:
      "Martedì Senza Identità, giovedì aperto a tutti i generi, venerdì e sabato a tema, domenica pomeriggio naked.",
    sourceUrl: "https://www.depotmilano.com/",
    links: [{ kind: "website", url: "https://www.depotmilano.com/" }],
  },
  {
    name: "Illumined",
    kind: "cruising",
    address: "Via Napo Torriani 12, Milano",
    openingHours: "Sempre aperto",
    card: "ARCO",
    description: "Cruising club aperto giorno e notte, vicino alla Centrale.",
    sourceUrl: "https://www.arco.lgbt/en/club/mos/",
  },
  {
    name: "Bangalov",
    kind: "cruising",
    address: "Via Calabria 5, Milano",
    openingHours: "Mar 22-02:30, gio-ven 22-02, sab 22-03",
    card: "ARCO",
    description: "Cruising club con serate a tema.",
    notes:
      "Martedì Open Mind (bisex, tutti i generi), giovedì NoFace (solo uomini), venerdì naked o intimo (solo uomini), sabato a tema.",
    sourceUrl: "https://www.arco.lgbt/en/club/bangalov/",
  },
  {
    name: "Company Club",
    kind: "bar",
    address: "Via Benadir 14, Milano",
    openingHours: "Gio 21-03, ven 21-05, sab 21-04, dom 19-02",
    card: "ARCO",
    description: "Il bar degli orsi. Organizza serate bear anche altrove.",
    notes: "Per Google il sabato apre alle 21:30 e chiude alle 05.",
    sourceUrl: "https://www.arco.lgbt/en/club/company-milano/",
  },
  {
    name: "Royal Hammam",
    kind: "sauna",
    address: "Via Plezzo 16, Milano",
    openingHours: "Lun-ven 11-23, da sab alle 11 no-stop fino a dom alle 23",
    card: "ARCO",
    description:
      "Sauna aperta tutti i giorni dell'anno, no-stop nel weekend. Il venerdì c'è la Spa Lounge.",
    sourceUrl: "https://www.arco.lgbt/en/club/royal-hammam/",
  },
  {
    name: "Fenix Sauna",
    kind: "sauna",
    address: "Via Oropa 3, Milano",
    openingHours: "Lun-sab 13-21, dom 12-21",
    card: "ARCO",
    description: "Sauna con area cruising.",
    notes: "Per Google chiude alle 20.",
    sourceUrl: "https://www.fenixsauna.it/",
    links: [{ kind: "website", url: "https://www.fenixsauna.it/" }],
  },
  {
    name: "Metrò",
    kind: "sauna",
    address: "Via Schiaparelli 1, Milano",
    openingHours: "Tutti i giorni 12-24",
    card: "ARCO",
    description: "Sauna aperta tutti i giorni fino a mezzanotte.",
    sourceUrl: "https://www.arco.lgbt/en/club/metro-sauna-milano/",
  },
  {
    name: "TBlue",
    kind: "sauna",
    address: "Via E. Breda 158, Milano",
    openingHours: "Tutti i giorni 13-21",
    card: "ARCO",
    description: "Sauna aperta tutti i pomeriggi.",
    sourceUrl: "https://www.arco.lgbt/en/club/tblue-sauna/",
  },
  {
    name: "Mono Bar",
    kind: "bar",
    address: "Via Lecco 6, Milano",
    openingHours: "Mar-gio 18-01:30, ven-sab 18-02, dom 18-01",
    card: false,
    description: "Bar queer di via Lecco, buono per l'aperitivo.",
    sourceUrl: "https://www.instagram.com/monobarmilano/",
    links: [
      { kind: "instagram", url: "https://www.instagram.com/monobarmilano/" },
    ],
  },
  {
    name: "Lecco Milano",
    card: false,
    kind: "bar",
    address: "Via Lecco 5, Milano",
    openingHours: "Mar-sab 17-02",
    description:
      "Cocktail bar queer, gli stessi che organizzano Il Borgo delle Perse.",
    sourceUrl: "https://www.instagram.com/leccomilano/",
    links: [
      { kind: "instagram", url: "https://www.instagram.com/leccomilano/" },
    ],
  },
  {
    name: "Sui Generis",
    card: false,
    kind: "bar",
    address: "Via Panfilo Castaldi 31, Milano",
    openingHours: "Tutti i giorni 17-02",
    description: "Bar gay in zona Porta Venezia.",
    sourceUrl: "https://www.instagram.com/suigenerismilano/",
    links: [
      { kind: "instagram", url: "https://www.instagram.com/suigenerismilano/" },
    ],
  },
  {
    name: "Red Cafè",
    card: false,
    kind: "bar",
    address: "Via Lecco 5, Milano",
    openingHours: "Tutti i giorni 17-02",
    description: "Bar gay di via Lecco.",
    sourceUrl: "https://www.facebook.com/redCafeMilano",
  },
  {
    name: "LOLA",
    card: false,
    kind: "bar",
    address: "Via Alessandro Tadino 6, Milano",
    openingHours: "Mer 18-01, gio 18-02, ven-sab 18-03, dom 17-01",
    description:
      "Bar queer con pubblico misto. A volte drag, karaoke o DJ set.",
    sourceUrl: "https://www.instagram.com/lola.bar.milano/",
    links: [
      { kind: "instagram", url: "https://www.instagram.com/lola.bar.milano/" },
    ],
  },
  {
    name: "Pop",
    card: false,
    kind: "bar",
    address: "Via Alessandro Tadino 5, Milano",
    openingHours: "Mar-mer e dom 18-00, gio 18-00:30, ven-sab 18-02",
    description: "Bar queer con pubblico misto, più lesbico che gay.",
    sourceUrl: "https://www.instagram.com/pop.milano",
    links: [
      { kind: "instagram", url: "https://www.instagram.com/pop.milano/" },
    ],
  },
  {
    name: "NoLoSo",
    card: false,
    kind: "bar",
    address: "Via Luigi Varanini 5, Milano",
    openingHours: "Dom-gio 17:30-01, ven-sab 17:30-02",
    description:
      "Bar queer a NoLo: aperitivo, DJ set nel weekend e brunch la domenica.",
    sourceUrl: "https://www.instagram.com/noloso.milano/",
    links: [
      { kind: "instagram", url: "https://www.instagram.com/noloso.milano/" },
    ],
  },
  {
    name: "Don't Tell Mama",
    card: false,
    kind: "bar",
    address: "Via Pietro Crespi 10, Milano",
    openingHours: "Mer-gio 19-02, ven-sab 19-03, dom 19-01",
    description: "Bar queer con cabaret drag.",
    sourceUrl: "https://www.instagram.com/donttellmamamilano/",
    links: [
      {
        kind: "instagram",
        url: "https://www.instagram.com/donttellmamamilano/",
      },
    ],
  },
  {
    name: "Euforia",
    kind: "bar",
    address: "Piazzale Lavater, Milano",
    openingHours: null,
    card: false,
    description: "Bar e ristorante queer con spettacoli drag.",
    sourceUrl: "https://www.euforiabar.it/",
    links: [{ kind: "website", url: "https://www.euforiabar.it/" }],
    certainty: "unverified",
    certaintyNote: "Ne parlano le guide, ma gli orari non sono verificati.",
  },
];

/** The places as event cards. `startsAt` (a date) is only used for sorting. */
export function placeEvents(startsAt: string): DanceEvent[] {
  return PLACES.map((place) => ({
    id: slug(place.name),
    kind: place.kind,
    isPlace: true,
    openingHours: place.openingHours,
    name: place.name,
    venue: place.name,
    address: place.address,
    town: "Milano",
    startsAt,
    endsAt: null,
    price: place.price ?? null,
    ...fixedCard(place.card),
    // Lists change night by night (Hot Dog, Depot): the dated events carry them.
    ...UNKNOWN_SIGNUP,
    description: place.description,
    imageUrl: null,
    sourceUrl: place.sourceUrl,
    ticketUrl: null,
    links: place.links ?? [],
    lastEntry: null,
    organizer: null,
    certainty: place.certainty ?? "recurring",
    certaintyNote:
      place.certaintyNote ?? "Orari controllati a mano il 1° dicembre 2026.",
    details: {
      images: [],
      djs: [],
      performers: [],
      crowd: [],
      music: [],
      dressCode: null,
      notes: place.notes ?? null,
    },
  }));
}

/** Links of the fixed place an event is held at: Hot Dog's for a night at Hot Dog. */
export function venueLinks(venue: string): EventLink[] {
  return (
    PLACES.find((place) => venueWords(place.name) === venueWords(venue))
      ?.links ?? []
  );
}

/** Adds the fixed places, dropping any that the agents reported anyway. */
export function withPlaces(
  events: DanceEvent[],
  startsAt: string,
): DanceEvent[] {
  const places = placeEvents(startsAt);
  const known = new Set(places.map((place) => place.id));
  return [
    ...events.filter(
      (event) => !(event.isPlace && known.has(slug(event.name))),
    ),
    ...places,
  ];
}

const USUAL_WORDS =
  "lunedi martedi mercoledi giovedi venerdi sabato domenica monday tuesday wednesday thursday friday saturday sunday serata notte night club milano al at";

/** A venue's name without generic words: "Hot Dog" for "Hot Dog Club Milano". */
function venueWords(name: string): string {
  return slug(name)
    .split("-")
    .filter((word) => !/^(club|bar|disco|cafe|the|milano|milan)$/.test(word))
    .join("-");
}

/** True for a night named only after its place: "Sabato Hot Dog" at Hot Dog Club. */
export function isUsualNight(
  fields: Partial<Record<"name" | "venue" | "place", string>>,
): boolean {
  const { name = "", venue = "", place } = fields;
  const words = slug(name).split("-").filter(Boolean);
  if (place === "yes" || words.length === 0) return false;
  return PLACES.filter(
    (item) => venueWords(item.name) === venueWords(venue),
  ).some((item) => {
    const usual = new Set([
      ...slug(item.name).split("-"),
      ...USUAL_WORDS.split(" "),
    ]);
    return words.every((word) => usual.has(word));
  });
}
