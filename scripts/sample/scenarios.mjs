// Edge-case scenarios for front-end testing, built on the invented two-month dataset.
// Each scenario is what one click would get: the click time, the window, a progress log and
// the events. Logs are shared by name. Shapes follow src/shared/progress.ts and run.ts.
// Usage: node scenarios.mjs <invented-events.json> <out.json>
// Reads log.json from the folder of the events file.
import fs from "node:fs";
import path from "node:path";

const [, , inFile, outFile] = process.argv;
const all = JSON.parse(fs.readFileSync(inFile, "utf8")).events.map(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropping the internal fields
  ({ _origin, _image, ...e }) => e,
);
const SITE = "https://example.org/chessiballa-fixture";

// ---------- window, same rules as src/agents/time-window.ts ----------
const addDays = (iso, n) => {
  const d = new Date(iso + "T12:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
function windowFor(nowLocal) {
  const date = nowLocal.slice(0, 10);
  const isoWeekday = ((new Date(date + "T12:00Z").getUTCDay() + 6) % 7) + 1;
  const twoSections = isoWeekday >= 6;
  return {
    nowLocal,
    startDate: date,
    endDate: addDays(date, 7 - isoWeekday + (twoSections ? 7 : 0)),
    twoSections,
  };
}
// In the window: places always; nights that start between the click and the last Sunday, or that
// started earlier and are still going at the click.
function inWindow(w) {
  return all.filter((e) => {
    if (e.isPlace) return true;
    const start = e.startsAt.length > 10 ? e.startsAt : `${e.startsAt}T23:59`;
    const ongoing = e.endsAt && start < w.nowLocal && e.endsAt > w.nowLocal;
    return (
      (start >= w.nowLocal || ongoing) && e.startsAt.slice(0, 10) <= w.endDate
    );
  });
}
const dance = (list) => list.filter((e) => !e.isPlace && e.kind === "dance");
const counts = (list) => ({
  dance: dance(list).length,
  extras: list.length - dance(list).length,
});

// ---------- logs ----------
const L = (type, data = {}) => ({ type, ...data });
const r = (role) => (o) => ({ role, ...o });
const R = r("researcher"),
  V = r("reviewer");
// Spread lines over `total` ms with uneven gaps (deterministic), the first one after `firstAt`.
function timed(lines, total, firstAt = 120) {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const weights = lines.map(() => 0.3 + rand() * 1.7);
  const sum = weights.reduce((a, b) => a + b, 0);
  let t = firstAt;
  return lines.map((l, i) => {
    const out = { ...l, ms: Math.round(t) };
    t += ((total - firstAt) * weights[i]) / sum;
    return out;
  });
}
const fetchPair = (slug, title) => [
  L("fetch", R({ url: `${SITE}/site/${slug}` })),
  L("fetch_done", R({ url: `${SITE}/site/${slug}`, title })),
];
const searchPair = (query, results) => [
  L("search", R({ query })),
  L("search_done", R({ query, results })),
];
const discard = (name, why, reason) =>
  L("discard", V({ text: `Scartata ${name}: ${why}`, name, reason }));

const testLog = JSON.parse(
  fs.readFileSync(path.join(path.dirname(inFile), "log.json"), "utf8"),
);

const researchLong = [
  L("stage", { role: "researcher" }),
  ...fetchPair("la-fossa", "La Fossa"),
  ...fetchPair("officina-nove", "Officina Nove"),
  ...fetchPair("la-serra", "La Serra"),
  ...fetchPair("circolo-luppolo", "Circolo Luppolo"),
  ...fetchPair("capannone-7", "Capannone 7"),
  ...fetchPair("ferro-club", "Ferro Club"),
  ...fetchPair("vapore-sauna", "Vapore Sauna"),
  ...fetchPair("mammut", "Mammut"),
  ...fetchPair("binario-zero", "Binario Zero"),
  L(
    "tool_error",
    R({
      tool: "web_fetch",
      target: `${SITE}/site/bar-sottovoce`,
      errorCode: "unavailable",
    }),
  ),
  ...searchPair("serata gay venerdì Milano", 12),
  ...fetchPair("venerdi-sbagliato", "Venerdì Sbagliato"),
  ...searchPair("party bear Milano dicembre", 8),
  ...fetchPair("pelo", "PELO tour"),
  ...searchPair("techno queer Milano", 6),
  ...fetchPair("frastuono", null),
  L(
    "tool_error",
    R({
      tool: "web_fetch",
      target: `${SITE}/site/tickets-frastuono`,
      errorCode: "too_many_requests",
    }),
  ),
  ...searchPair("aperitivo LGBT domenica Milano", 9),
  ...searchPair("serata gay Sesto San Giovanni", 3),
  ...searchPair("sauna gay Milano orari", 10),
  ...fetchPair("sauna-nebbia", "Sauna Nebbia"),
  ...searchPair("cruising club Milano", 7),
  ...fetchPair("la-tana", "La Tana"),
  ...searchPair("pattinaggio queer Milano", 2),
  ...fetchPair("ghiacciaia-isola", "Ghiacciaia Isola"),
  ...searchPair("circuit party Milano gennaio", 0),
  L("other_tool", R({ name: "code_execution" })),
  L("stage", { role: "reviewer" }),
  discard("Bingo in Tacchi", "è solo uno show, non si balla", "showOnly"),
  discard("Notte Bianca Bergamo", "fuori dalla zona di Milano", "outOfArea"),
  discard("LACCA", "doppione", "duplicate"),
  discard("Techno Club Lambrate", "niente di gay", "notGay"),
  discard("Halloween al Velluto", "fuori dal periodo", "outsideWindow"),
  discard("Ladies Night Isola", "serata solo per donne", "notGay"),
  discard("Giovedì al Velluto", "è la serata solita del locale", "usualNight"),
  L("stage", { role: "formatter" }),
];

const logs = {
  // ~4.5 s, all goes well (the existing test log).
  test: testLog,
  // Real timing, about 100 s: for the replay cache and the idle phrases between lines.
  real: timed([...researchLong, L("done", { events: 31 })], 100_000, 1_800),
  // Cold start: nothing for 9 s, then a normal short run.
  slowStart: timed(
    [
      ...researchLong.slice(0, 9),
      L("stage", { role: "reviewer" }),
      L("stage", { role: "formatter" }),
      L("done", { events: 31 }),
    ],
    16_000,
    9_000,
  ),
  // The run breaks during research: an `error` line comes before the stream closes.
  failed: timed(
    [
      ...researchLong.slice(0, 14),
      L("error", { code: "timeout", retryable: true }),
    ],
    40_000,
    800,
  ),
  // The connection drops: lines stop, no `done` and no `error`. The page must notice on its own.
  dropped: timed(researchLong.slice(0, 11), 25_000, 800),
  // Nothing found: discards only, then done with 0.
  empty: timed(
    [
      L("stage", { role: "researcher" }),
      ...searchPair("serata gay lunedì Milano", 0),
      ...searchPair("serata queer Milano stasera", 1),
      L("stage", { role: "reviewer" }),
      discard("Karaoke al Pub", "niente di gay", "notGay"),
      L("stage", { role: "formatter" }),
      L("done", { events: 0 }),
    ],
    4_500,
  ),
};

// ---------- stress events: data that can break a card ----------
const base = (o) => ({
  kind: "dance",
  isPlace: false,
  openingHours: null,
  venue: "Officina Nove",
  address: "Via dei Torni 9, Milano",
  town: "Milano",
  endsAt: null,
  price: null,
  cardNeeded: null,
  cardName: null,
  cardNote: null,
  signup: null,
  signupUrl: null,
  signupNote: null,
  imageUrl: null,
  sourceUrl: null,
  ticketUrl: null,
  links: [],
  lastEntry: null,
  organizer: null,
  certainty: "confirmed",
  certaintyNote: "Annunciata per questa data.",
  ...o,
  details: {
    images: [],
    djs: [],
    performers: [],
    crowd: [],
    music: [],
    dressCode: null,
    notes: null,
    ...o.details,
  },
});
const STRESS_DAY = "2026-12-05";
const stress = [
  base({
    id: "stress-long",
    name: "Festa di chiusura della stagione autunnale del collettivo Notti Lunghe con ospiti",
    startsAt: `${STRESS_DAY}T23:00`,
    endsAt: "2026-12-06T07:00",
    venue:
      "Ex Magazzino Ferroviario Riqualificato della Stazione di Porta Romana",
    address: "Viale dei Magazzini Vuoti 112, scala B, cortile interno, Milano",
    price:
      "15 € entro mezzanotte, 20 € dopo, 25 € alla porta senza lista, ridotto con tessera",
    cardNeeded: true,
    cardName: "ARCO o ARCI o Arcigay",
    cardNote:
      "Il circolo accetta tre tessere diverse, ma la richiesta online va fatta almeno 48 ore prima e approvata dal consiglio direttivo, altrimenti all'ingresso non si entra.",
    signup: "required",
    signupUrl: `${SITE}/lista/notti-lunghe`,
    signupNote:
      "Lista online obbligatoria entro le 18 del giorno stesso, con nome e cognome come sul documento: senza, alla porta si paga il prezzo pieno e si rischia di restare fuori.",
    links: [
      { kind: "instagram", url: `${SITE}/instagram/nottilunghe` },
      { kind: "telegram", url: `${SITE}/telegram/nottilunghe` },
      { kind: "website", url: `${SITE}/website/nottilunghe` },
    ],
    lastEntry: "04:00",
    organizer:
      "Collettivo Notti Lunghe con Amici e Amiche della Notte Milanese",
    description:
      "Otto ore di musica su tre sale: house nella grande, pop e trash nella media, techno nella piccola. Guardaroba, cibo dalle tre e un'area chill con divani per chi vuole solo chiacchierare un po'.",
    imageUrl: `/sample/flyer-lacca.svg`,
    details: {
      djs: [
        "Marco Sette",
        "Gaia Tempesta",
        "Ruggine",
        "Nico Fumo",
        "Teo Vinile",
        "DJ Cipria",
        "Kappa Nove",
      ],
      performers: ["Carla Strass", "Mina Vagante", "Tina Turbo"],
      crowd: [
        "gay",
        "lesbiche",
        "persone trans e non binarie",
        "amici",
        "over 30 e under 30",
      ],
      music: [
        "house",
        "deep house",
        "pop anni 2000",
        "trash italiana",
        "techno industriale",
      ],
      dressCode:
        "libero, ma il glitter è caldamente consigliato da chi organizza",
      notes:
        "Ultimo ingresso alle quattro. Niente foto in pista. Il guardaroba costa 3 € e chiude alle sei. Navetta da Porta Romana ogni venti minuti.",
      images: [
        `/sample/flyer-lacca-retro.svg`,
        `/sample/flyer-lacca-sala.svg`,
        `/sample/flyer-pelo-sala.svg`,
        `/sample/flyer-frastuono-sala.svg`,
      ],
    },
  }),
  base({
    id: "stress-html",
    name: "<b>Serata</b> <script>alert('x')</script>",
    startsAt: `${STRESS_DAY}T22:00`,
    description:
      "Testo con <img src=x onerror=alert(1)> dentro: la pagina deve mostrarlo così com'è, senza eseguirlo.",
    price: "<i>10 €</i>",
    details: {
      djs: ["<u>DJ Tag</u>"],
      notes: '&amp; &lt;ok&gt; e una "citazione"',
    },
  }),
  base({
    id: "stress-links",
    name: "Link non validi",
    startsAt: `${STRESS_DAY}T22:30`,
    description:
      "Fonte in http, biglietti con javascript: e immagine data:. La pagina deve scartare tutti e tre.",
    sourceUrl: "http://example.org/chessiballa-fixture/insecure",
    ticketUrl: "javascript:alert(1)",
    signupUrl: "http://example.org/chessiballa-fixture/lista",
    links: [
      { kind: "instagram", url: "javascript:alert(1)" },
      { kind: "website", url: "http://example.org/insecure" },
    ],
    imageUrl: "data:image/png;base64,iVBORw0KGgo=",
    details: { images: ["ftp://example.org/a.jpg", `/sample/flyer-miele.svg`] },
  }),
  base({
    id: "stress-broken-image",
    name: "Immagine che non si carica",
    startsAt: `${STRESS_DAY}T23:30`,
    description:
      "L'immagine principale e una della galleria non esistono: deve apparire il segnaposto.",
    imageUrl: `/sample/does-not-exist.svg`,
    details: {
      images: [`/sample/missing-too.svg`, `/sample/flyer-befana-retro.svg`],
    },
  }),
  base({
    id: "stress-minimal",
    name: "Serata X",
    startsAt: STRESS_DAY,
    venue: "da annunciare",
    address: null,
    description: "Solo nome, giorno e città.",
    certainty: "unverified",
    certaintyNote: "Notizia incerta, da verificare.",
  }),
  base({
    id: "stress-typography",
    name: "Sant’Ambrogio “Ultimo Giro” 🪩 — Ça va?",
    startsAt: `${STRESS_DAY}T21:00`,
    endsAt: `${STRESS_DAY}T23:59`,
    description:
      "Apostrofi curvi, virgolette, emoji, accenti (è é à ò ù) e un trattino lungo: devono uscire tutti bene.",
    details: { crowd: ["tutt*"], music: ["chanson française"] },
  }),
  base({
    id: "stress-midnight",
    name: "Parte a mezzanotte",
    startsAt: "2026-12-06T00:00",
    endsAt: "2026-12-06T00:01",
    description:
      "Inizia alle 00:00 di domenica: nel calendario è domenica, ma per chi esce è il sabato sera.",
    details: { notes: "Dura un minuto." },
  }),
  base({
    id: "stress-recurring-no-time",
    kind: "dance",
    name: "Ricorrente senza orario",
    startsAt: STRESS_DAY,
    certainty: "recurring",
    certaintyNote: "Di solito c'è ogni settimana, data non verificata.",
    description: "Ricorrente senza orario, prezzo o immagine.",
  }),
];

// ---------- scenarios ----------
function scenario(nowLocal, log, events, extra = {}) {
  const w = windowFor(nowLocal);
  // Each scenario gets its own copy of the log, with `done` matching its events.
  // Places carry the click date, like placeEvents() in src/agents/places.ts (only used for sorting).
  events = events.map((e) => (e.isPlace ? { ...e, startsAt: w.startDate } : e));
  const lines = logs[log].map((l) =>
    l.type === "done" ? { ...l, events: events.length } : l,
  );
  return {
    now: nowLocal,
    window: { startDate: w.startDate, endDate: w.endDate },
    twoSections: w.twoSections,
    logName: log,
    ...extra,
    log: lines,
    events,
    counts: counts(events),
  };
}
const thursdayNow = "2026-12-03T18:30";
const thursday = inWindow(windowFor(thursdayNow));
const scenarios = {
  // Normal weekday click: many nights plus the extras.
  many: scenario(thursdayNow, "test", thursday),
  // Saturday afternoon: two sections, this weekend and next week.
  saturday: scenario(
    "2026-12-05T15:00",
    "test",
    inWindow(windowFor("2026-12-05T15:00")),
  ),
  // Friday 01:00: Thursday at Velluto is still going (started 23:30, ends 03:00).
  ongoing: scenario(
    "2026-12-11T01:00",
    "test",
    inWindow(windowFor("2026-12-11T01:00")),
  ),
  // 2-4 dance nights, no extras.
  few: scenario(thursdayNow, "test", dance(thursday).slice(0, 3)),
  // One dance night only.
  one: scenario(thursdayNow, "test", dance(thursday).slice(0, 1)),
  // No dance nights, only saunas, bars and cruising.
  extrasOnly: scenario(
    thursdayNow,
    "test",
    thursday.filter((e) => e.isPlace),
  ),
  // Nothing at all.
  none: scenario(thursdayNow, "empty", []),
  // Cards that try to break the layout or the safety rules.
  stress: scenario("2026-12-05T15:00", "test", stress),
  // Real timing for the replay cache.
  realTiming: scenario(thursdayNow, "real", thursday),
  // Cold start before the first line.
  slowStart: scenario(thursdayNow, "slowStart", thursday),
  // Run fails or the connection drops: no events.
  failed: scenario(thursdayNow, "failed", []),
  dropped: scenario(thursdayNow, "dropped", []),
  // Budget spent or key expired: the sample is shown, labelled as an example.
  demoBudget: scenario(thursdayNow, "test", thursday, {
    source: "sample",
    fallbackReason: "budget",
  }),
  demoExpired: scenario(thursdayNow, "test", thursday, {
    source: "sample",
    fallbackReason: "expired",
  }),
};

fs.writeFileSync(
  outFile,
  JSON.stringify(
    {
      invented: true,
      scenarios,
    },
    null,
    2,
  ),
);
for (const [k, s] of Object.entries(scenarios))
  console.log(
    k.padEnd(12),
    s.now,
    s.twoSections ? "2 sez" : "     ",
    s.logName.padEnd(9),
    JSON.stringify(s.counts),
  );
for (const [k, l] of Object.entries(logs))
  console.log(
    "log",
    k.padEnd(10),
    l.length,
    "lines, last at",
    l.at(-1).ms,
    "ms",
  );
