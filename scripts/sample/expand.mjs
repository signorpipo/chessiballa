// Expands catalog.mjs into DanceEvent objects for every day of the window.
// Usage: node expand.mjs <out.json> (build.mjs runs every step)
import fs from "node:fs";
import {
  WINDOW,
  CLOSED,
  venues,
  places,
  series,
  specials,
} from "./catalog.mjs";
import { DETAILS } from "./details.mjs";

const out = process.argv[2];
const slug = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
const addDays = (iso, n) => {
  const d = new Date(iso + "T12:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dow = (iso) => new Date(iso + "T12:00Z").getUTCDay();
const SITE = "https://example.org/chessiballa-fixture"; // fake ticket, sign-up and profile links: never real sites
// Our own flyers, served by Vite from public/sample/. A relative path, unlike real cards
// (https:// only). The page does not show images yet; how it loads these is still open.
const IMG = "/sample";

// Card notes copied from src/agents/membership-cards.ts (rules checked 2026-12-04).
const CARD_NOTES = {
  ARCO: "Si fa all'ingresso di un club ARCO con un documento e viene rilasciata subito; il prezzo lo decide il club. La AllClubs vale un anno in tutti i club ARCO.",
  Arcigay:
    "Si chiede online o in una sede Arcigay: almeno 10 € l'anno, vale 365 giorni. Di solito vale anche nei circoli ARCI.",
  ARCI: "Va chiesta al circolo, che deve approvarla: alcuni accettano la domanda online, ma si ritira al circolo e non esistono tessere giornaliere. Conviene chiederla prima. Vale in tutti i circoli ARCI fino al 30 settembre.",
  AICS: null,
  ACSI: null,
};
// `card` in details.mjs wins; otherwise the catalog's `arco` (true / false / unknown).
function cardFields(arco, card) {
  if (card) {
    const names = card.name ? card.name.split(" o ") : [];
    const tableNote = names.length === 1 ? CARD_NOTES[names[0]] : null;
    return {
      cardNeeded: true,
      cardName: card.name ?? null,
      cardNote: card.note ?? tableNote ?? null,
    };
  }
  if (arco === true)
    return { cardNeeded: true, cardName: "ARCO", cardNote: CARD_NOTES.ARCO };
  if (arco === false)
    return { cardNeeded: false, cardName: null, cardNote: null };
  return { cardNeeded: null, cardName: null, cardNote: null };
}

const NOTES = {
  confirmed: "Annunciata per questa data.",
  recurring: "Di solito c'è ogni settimana, data non verificata.",
  unverified: "Notizia incerta, da verificare.",
};

function card(o, date) {
  const where = o.at
    ? venues[o.at]
    : { venue: o.venue, address: o.address ?? null, town: o.town };
  const startsAt = o.time ? `${date}T${o.time}` : date;
  const endDate =
    o.end && (o.nextDay || o.end < (o.time ?? "00:00"))
      ? addDays(date, 1)
      : date;
  const id = `${slug(o.name)}-${o.isPlace ? "place" : date}`;
  const base = o.baseName ?? o.name; // themed nights keep the series' details
  const {
    gallery = [],
    ticket = false,
    card,
    signup,
    links = [],
    lastEntry = null,
    organizer = null,
    ...extra
  } = DETAILS[base] ?? {};
  const images = gallery.map((v) => `${IMG}/${o.image ?? slug(base)}-${v}.svg`);
  return {
    id,
    kind: o.kind ?? "dance",
    isPlace: !!o.isPlace,
    openingHours: o.openingHours ?? null,
    name: o.name,
    ...where,
    startsAt,
    endsAt: o.end && o.time ? `${endDate}T${o.end}` : null,
    price: o.price ?? null,
    ...cardFields(o.arco, card),
    signup: signup?.status ?? null,
    signupUrl: signup?.url ? `${SITE}/lista/${slug(base)}` : null,
    signupNote: signup?.note ?? null,
    description: o.description,
    imageUrl: o.image ? `${IMG}/${o.image}.svg` : null,
    sourceUrl: null, // the sample has no source links (CLAUDE.md, Fallback)
    ticketUrl:
      (o.certainty === "confirmed" || ticket) && o.price
        ? `${SITE}/tickets/${id}`
        : null,
    links: links.map(([kind, handle]) => ({
      kind,
      url: `${SITE}/${kind}/${handle}`,
    })),
    lastEntry,
    organizer,
    certainty: o.certainty,
    certaintyNote: o.certaintyNote ?? NOTES[o.certainty],
    details: {
      djs: [],
      performers: [],
      crowd: [],
      music: [],
      dressCode: null,
      notes: null,
      ...o.details,
      ...extra,
      images,
    },
    // Not part of DanceEvent: which catalog entry this came from, handy for tests and for the flyer generator.
    _origin: o.isPlace
      ? "place"
      : o.date
        ? "special"
        : o.nth
          ? "monthly"
          : o.from
            ? "seasonal"
            : "weekly",
    _image: o.image ?? null,
  };
}

const events = [];
for (const p of places)
  events.push(card({ ...p, isPlace: true }, WINDOW.start));
for (const s of specials) events.push(card(s, s.date));
for (const s of series) {
  for (
    let d = s.from ?? WINDOW.start;
    d <= (s.to ?? WINDOW.end);
    d = addDays(d, 1)
  ) {
    if (dow(d) !== s.dow || CLOSED.includes(d)) continue;
    if (s.nth && Math.ceil(Number(d.slice(8)) / 7) !== s.nth) continue;
    if (d < WINDOW.start || d > WINDOW.end) continue;
    const theme = s.themes?.[d];
    const e = card(
      theme
        ? {
            ...s,
            baseName: s.name,
            name: `${s.name}: ${theme}`,
            description: `Tema della serata: ${theme}. ${s.description}`,
            certainty: "confirmed",
          }
        : s,
      d,
    );
    events.push(e);
  }
}
events.sort(
  (a, b) =>
    a.startsAt.localeCompare(b.startsAt) || a.name.localeCompare(b.name),
);

const ids = new Set(events.map((e) => e.id));
if (ids.size !== events.length) throw new Error("duplicate ids");

fs.writeFileSync(
  out,
  JSON.stringify({ invented: true, window: WINDOW, events }, null, 2),
);
const count = (k) =>
  events.reduce((a, e) => ((a[e[k]] = (a[e[k]] ?? 0) + 1), a), {});
console.log(events.length, "events");
console.log("kind", count("kind"));
console.log("certainty", count("certainty"));
console.log("origin", count("_origin"));
console.log(
  "with image",
  events.filter((e) => e.imageUrl).length,
  "| flyers to make:",
  new Set(events.map((e) => e._image).filter(Boolean)).size,
);
