import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCard,
  withUniqueIds,
  withWeekly,
  type CardText,
} from "./cards.js";
import { finding, page, TUESDAY_WINDOW } from "./test-helpers.js";
import { weeklyNights } from "./weekly-nights.js";

const text: CardText = {
  id: 1,
  description: "Bella serata.",
  price: "15 €",
  openingHours: "Ven 23-05",
  ticketUrl: "https://tickets.it/angels",
  djs: ["DJ X"],
  performers: [],
  crowd: [],
  music: ["pop"],
  dressCode: null,
  notes: "Due sale.",
};
const fields = {
  name: "Toilet Angels 🎉",
  kind: "dance",
  venue: "Amnesia",
  address: "unknown",
  town: "Milano",
  date: "2026-12-04",
  start: "23:30",
  end: "05:00",
  card: "no",
  sources: "https://list.it/\nhttps://angels.it/",
  details: "biglietti: https://tickets.it/angels",
};
const verdict = { certainty: "confirmed", reason: "Annunciata." };
const build = (
  more: Record<string, string> = {},
  cardText: CardText | undefined = text,
  pages: Parameters<typeof buildCard>[3] = [],
) =>
  buildCard(
    finding({ ...fields, ...more }, 1, verdict),
    cardText,
    TUESDAY_WINDOW,
    pages,
  );

test("buildCard takes the facts from the finding and the texts from the agent", () => {
  const { date, event } = build()!;
  assert.equal(date, "2026-12-04");
  assert.equal(event.id, "toilet-angels-2026-12-04");
  assert.equal(event.name, "Toilet Angels");
  assert.equal(event.startsAt, "2026-12-04T23:30");
  assert.equal(event.endsAt, "2026-12-05T05:00");
  assert.equal(event.address, null);
  assert.equal(event.cardNeeded, false);
  assert.equal(event.cardName, null);
  assert.equal(event.certainty, "confirmed");
  assert.equal(event.certaintyNote, "Annunciata.");
  assert.equal(event.description, "Bella serata.");
  assert.equal(event.openingHours, null);
  assert.deepEqual(event.details.djs, ["DJ X"]);
  assert.equal(event.details.notes, "Due sale.");
});

test("buildCard shows the card a night needs and how to get it", () => {
  const { event } = build({ card: "tessera ARCI 2026" })!;
  assert.equal(event.cardNeeded, true);
  assert.equal(event.cardName, "ARCI");
  assert.match(event.cardNote ?? "", /circolo/);
});

test("buildCard keeps a members-only night whose card is not named", () => {
  const { event } = build({ card: "yes (riservato ai soci)" })!;
  assert.equal(event.cardNeeded, true);
  assert.equal(event.cardName, null);
});

test("buildCard reads an old run's arco_card as unknown", () => {
  const old = Object.fromEntries(
    Object.entries({ ...fields, arco_card: "yes" }).filter(
      ([key]) => key !== "card",
    ),
  );
  const { event } = buildCard(finding(old), text, TUESDAY_WINDOW, [])!;
  assert.equal(event.cardNeeded, null);
  assert.equal(event.cardName, null);
});

test("buildCard takes the list from the event's own page before the Researcher's word", () => {
  // A home page is about the whole venue, so the event's own page needs a path.
  const url = "https://angels.it/serata";
  const own = page("Toilet Angels\nPer entrare\nNessuna lista\nDove", {
    url,
    eventPage: { title: "Toilet Angels", image: null },
  });
  const sources = `${fields.sources}\n${url}`;
  const { event } = build({ signup: "required", sources }, text, [own])!;
  assert.equal(event.signup, "no");
  assert.equal(event.signupUrl, null);
});

test("buildCard uses the Researcher's sign-up when the page says nothing", () => {
  const { event } = build({
    signup: "optional",
    signup_url: "https://angels.it/lista",
    signup_note: "In lista sconto di 5 €. Info al 333 123 4567.",
  })!;
  assert.equal(event.signup, "optional");
  assert.equal(event.signupUrl, "https://angels.it/lista");
  assert.equal(event.signupNote, "In lista sconto di 5 €.");
});

test("buildCard falls back to the venue's fixed sign-up, else unknown", () => {
  assert.equal(build()!.event.signup, null);
  const { event } = build({ venue: "Main Club" })!;
  assert.equal(event.signup, "optional");
  assert.equal(event.signupUrl, "https://www.mainclub.it/");
});

test("buildCard takes the links from the pages the event names, then the venue's", () => {
  const url = "https://linktr.ee/toiletangels";
  const linktree = page(
    "Toilet Angels (https://www.instagram.com/toiletangels/?igsh=x) (https://www.instagram.com/p/C1ab/) DJ X (https://www.instagram.com/djx/)",
    { url },
  );
  const sources = `${fields.sources}
${url}`;
  assert.deepEqual(build({ sources }, text, [linktree])!.event.links, [
    { kind: "instagram", url: "https://www.instagram.com/toiletangels/" },
    { kind: "website", url },
  ]);
  assert.deepEqual(build()!.event.links, []);
  const atHotDog = build({ venue: "Hot Dog Club" })!.event.links;
  assert.ok(
    atHotDog.some(({ url }) => url === "https://t.me/hotdogclubmilano"),
  );
});

test("buildCard reads the last entry and the organiser only when given", () => {
  const { event } = build({
    last_entry: "ultimo ingresso 2.30",
    organizer: "Collettivo Angeli",
  })!;
  assert.equal(event.lastEntry, "02:30");
  const two = (last_entry: string) => build({ last_entry })!.event.lastEntry;
  // The opening time must not pass for the last entry.
  assert.equal(two("dalle 23:30, ultimo ingresso 02:00"), "02:00");
  assert.equal(two("23:30-05:00"), null);
  assert.equal(event.organizer, "Collettivo Angeli");
  const none = build({ last_entry: "unknown", organizer: "none" })!.event;
  assert.equal(none.lastEntry, null);
  assert.equal(none.organizer, null);
  // The venue is not an organiser of its own.
  assert.equal(build({ organizer: "Amnesia Milano" })!.event.organizer, null);
  assert.equal(
    build({ organizer: "Info 333 123 4567" })!.event.organizer,
    null,
  );
});

test("buildCard drops a ticket link the agents never reported", () => {
  assert.equal(build()!.event.ticketUrl, "https://tickets.it/angels");
  const invented = { ...text, ticketUrl: "https://invented.it/" };
  assert.equal(build({}, invented)!.event.ticketUrl, null);
});

test("buildCard works without the agent's texts", () => {
  const { event } = buildCard(finding(fields), undefined, TUESDAY_WINDOW, [])!;
  assert.equal(event.description, "Toilet Angels, Amnesia.");
  assert.equal(event.certainty, "unverified");
});

test("buildCard links the page that proves the date", () => {
  assert.equal(build()!.event.sourceUrl, "https://list.it/");
  const proof = page("Toilet Angels 4 dicembre", { url: "https://angels.it/" });
  assert.equal(build({}, text, [proof])!.event.sourceUrl, "https://angels.it/");
  // Not a page that the event doesn't name.
  const other = page("Toilet Angels 4 dicembre", { url: "https://other.it/" });
  assert.equal(build({}, text, [other])!.event.sourceUrl, "https://list.it/");
});

test("buildCard prefers the agent's image, then the event's own page", () => {
  const own = page("", {
    url: "https://a.it/angels",
    eventPage: { title: "Toilet Angels", image: "https://a.it/p.jpg" },
  });
  const named = { sources: "https://a.it/angels" };
  assert.equal(build(named, text, [own])!.event.imageUrl, "https://a.it/p.jpg");
  const image = "https://b.it/q.jpg";
  assert.equal(build({ ...named, image }, text, [own])!.event.imageUrl, image);
  assert.equal(build({ image: "none" })!.event.imageUrl, null);
});

test("buildCard says when the start is only the usual one", () => {
  const { event } = build({ start: "23:30 (usual)" })!;
  assert.equal(event.startsAt, "2026-12-04T23:30");
  assert.equal(event.details.notes, "Orario abituale. Due sale.");
});

test("buildCard says which night a start after midnight means", () => {
  const { event } = build({ date: "2026-12-05", start: "00:00" })!;
  assert.equal(event.startsAt, "2026-12-06T00:00");
  assert.equal(event.details.notes, "Notte tra sabato e domenica. Due sale.");
});

test("buildCard needs a name and a date", () => {
  assert.equal(build({ date: "presto" }), null);
  assert.equal(build({ name: "🎉" }), null);
});

test("a new place needs no date", () => {
  const { event } = build({ place: "yes", kind: "bar", date: "unknown" })!;
  assert.equal(event.isPlace, true);
  assert.equal(event.id, "toilet-angels");
  assert.equal(event.startsAt, "2026-12-01");
  assert.equal(event.openingHours, "Ven 23-05");
});

test("odd labels become safe ones", () => {
  const odd = buildCard(
    finding({ ...fields, kind: "concert" }, 1, {
      certainty: "maybe",
      reason: "x",
    }),
    text,
    TUESDAY_WINDOW,
    [],
  )!.event;
  assert.equal(odd.kind, "dance");
  assert.equal(odd.certainty, "unverified");
});

test("withUniqueIds tells apart two events with the same name and date", () => {
  const named = (name: string, venue: string) => build({ name, venue })!.event;
  const ids = withUniqueIds([
    named("Hot Party (Depot)", "Depot"),
    named("Hot Party (Hot Dog)", "Hot Dog"),
    named("Hot Party", "Hot Dog"),
    named("Altra", "Depot"),
  ]).map(({ id }) => id);
  assert.deepEqual(ids, [
    "hot-party-2026-12-04",
    "hot-party-2026-12-04-hot-dog",
    "hot-party-2026-12-04-hot-dog-2",
    "altra-2026-12-04",
  ]);
});

test("withWeekly adds the weekly nights in order, without repeating them", () => {
  const weekly = weeklyNights(TUESDAY_WINDOW);
  const own = build({
    name: "Gatto Verde",
    venue: "Contatto Club",
    date: "2026-12-05",
  })!;
  const names = withWeekly([own], weekly).map((event) => event.name);
  assert.ok(names.includes("Gatto Verde"));
  assert.ok(!names.includes("Contatto"));
  assert.ok(names.includes("One Way"));
  const starts = withWeekly([own], weekly).map((event) => event.startsAt);
  assert.deepEqual(starts, [...starts].sort());
  // Another evening at the same venue doesn't replace it.
  const friday = build({ venue: "Contatto", date: "2026-12-04" })!;
  assert.equal(withWeekly([friday], weekly).length, weekly.length + 1);
});

test("an image the agent has doubts about is not used", () => {
  const image = "https://a.it/old.jpg (flyer of another edition) so: none";
  assert.equal(build({ image })!.event.imageUrl, null);
});

test("cards never show phone numbers or email addresses", () => {
  const { event } = build(
    {},
    {
      ...text,
      description: "Bella serata. Info 340 1234567!",
      notes: "Guardaroba gratis. Chiama +39 02 1234 5678. Lista: a@b.it",
      price: "15 € (info 3401234567)",
    },
  )!;
  assert.equal(event.description, "Bella serata.");
  assert.equal(event.details.notes, "Guardaroba gratis.");
  assert.equal(event.price, null);
  // Times, years, prices and Instagram names aren't phone numbers.
  const notes =
    "Dalle 23:30 alle 05:00 del 2026-12-05, 10-15 €, @contatto.club.";
  assert.equal(build({}, { ...text, notes })!.event.details.notes, notes);
});

test("the reason for the label has no contacts either", () => {
  const event = buildCard(
    finding(fields, 1, {
      certainty: "confirmed",
      reason: "Annunciata. Info 340 1234567.",
    }),
    text,
    TUESDAY_WINDOW,
    [],
  )!.event;
  assert.equal(event.certaintyNote, "Annunciata.");
});

test("a price that says there is no price is left empty", () => {
  for (const price of [
    "non indicato (su lista)",
    "Unknown",
    "n.d.",
    "da verificare",
  ])
    assert.equal(build({}, { ...text, price })!.event.price, null, price);
  assert.equal(build({}, { ...text, price: "gratis" })!.event.price, "gratis");
});

test("this week's edition keeps the name of its weekly night", () => {
  const weekly = weeklyNights(TUESDAY_WINDOW);
  const nameOf = (more: Record<string, string>) =>
    buildCard(
      finding({ ...fields, ...more }),
      text,
      TUESDAY_WINDOW,
      [],
      weekly,
    )!.event.name;
  const sunday = {
    name: "Sunday aperitivo karaoke and LGBTQ+ party",
    venue: "The Beach Milano",
    date: "2026-12-06",
    start: "20:30",
    details: "edizione de Il Borgo delle Perse",
  };
  assert.equal(nameOf(sunday), "Il Borgo delle Perse");
  // Another night at the same venue, or the same words on another evening.
  assert.equal(nameOf({ ...sunday, details: "altro" }), sunday.name);
  assert.equal(nameOf({ ...sunday, date: "2026-12-05" }), sunday.name);
  // A night called like its venue says nothing: the venue is always mentioned.
  const contatto = {
    name: "Gatto Verde",
    venue: "Contatto",
    date: "2026-12-05",
  };
  assert.equal(nameOf(contatto), "Gatto Verde");
});

test("an edition of a weekly night keeps its fixed links and organiser", () => {
  const { event } = buildCard(
    finding({
      ...fields,
      name: "Il Borgo delle Perse",
      venue: "The Beach",
      date: "2026-12-06",
      start: "19:30",
      // Run of 2026-12-05: the Researcher gave the night's own name as its organiser.
      organizer: "Il Borgo delle Perse",
    }),
    text,
    TUESDAY_WINDOW,
    [],
    weeklyNights(TUESDAY_WINDOW),
  )!;
  assert.equal(event.organizer, "Lecco Milano");
  assert.equal(event.links[0]?.url, "https://www.instagram.com/leccomilano/");
});

test("the reason for the label is one sentence", () => {
  const reason =
    "Annunciata dal Depot, dalle 23.30. Orario e prezzo sono quelli soliti.";
  const event = buildCard(
    finding(fields, 1, { certainty: "confirmed", reason }),
    text,
    TUESDAY_WINDOW,
    [],
  )!.event;
  assert.equal(event.certaintyNote, "Annunciata dal Depot, dalle 23.30.");
});

test("phone numbers are recognised, dates and seasons are not", () => {
  const notes = (value: string) =>
    build({}, { ...text, notes: value })!.event.details.notes;
  for (const value of [
    "Info 340-1234567.",
    "Info 340 1234567.",
    "Info 340 12 34 567.",
    "Info +39-340-1234567.",
    "Info 0039 340 1234567.",
    "Info +44 7700 900123.",
    "Chiama 02-12345678.",
    "Scrivi a a.b@c.it.",
  ])
    assert.equal(notes(value), null, value);
  for (const value of [
    "Stagione 2026/2027.",
    "Annunciata per il 05/12/2026.",
    "Dal 05-12-2026 al 06.12.2026, 23:30.",
    "Biglietti 1000 2000.",
    "Mar-mer 21-02, gio-sab 21-04.",
  ])
    assert.equal(notes(value), value);
});

test("no text field shows contacts", () => {
  const contact = "info 340 1234567";
  const { event } = build(
    { place: "yes" },
    {
      ...text,
      openingHours: contact,
      djs: ["DJ X", contact],
      performers: [`TIGER, ${contact}`],
      crowd: [contact],
      music: [contact],
      dressCode: contact,
    },
  )!;
  assert.doesNotMatch(JSON.stringify(event), /1234567/);
  assert.deepEqual(event.details.djs, ["DJ X"]);
});

test('a price may start with "non"', () => {
  const price = "non soci 20 €, soci 15 €";
  assert.equal(build({}, { ...text, price })!.event.price, price);
});

test("the one-sentence reason doesn't stop at an initial", () => {
  const reason = "Annunciata in Via F. Cavallotti dal locale.";
  const event = buildCard(
    finding(fields, 1, { certainty: "confirmed", reason }),
    text,
    TUESDAY_WINDOW,
    [],
  )!.event;
  assert.equal(event.certaintyNote, reason);
});

test("several images or a markdown link still give the first image", () => {
  for (const image of [
    "https://a.it/1.jpg\nhttps://a.it/2.jpg",
    "[flyer](https://a.it/1.jpg)",
    "https://a.it/1.jpg, https://a.it/2.jpg",
  ])
    assert.equal(build({ image })!.event.imageUrl, "https://a.it/1.jpg", image);
});

test("an edition of a weekly night is at least recurring", () => {
  const weekly = weeklyNights(TUESDAY_WINDOW);
  const rebel = (certainty: string, name = "REBEL NIGHT + SUPERQUEENS") =>
    buildCard(
      finding(
        {
          ...fields,
          name,
          venue: "Q Club Milano",
          date: "2026-12-05",
          start: "00:00",
        },
        1,
        { certainty, reason: "Forse." },
      ),
      text,
      TUESDAY_WINDOW,
      [],
      weekly,
    )!.event;
  const doubtful = rebel("unverified");
  assert.equal(doubtful.name, "RebelNight");
  assert.equal(doubtful.certainty, "recurring");
  assert.match(doubtful.certaintyNote, /ogni sabato/);
  assert.equal(rebel("confirmed").certaintyNote, "Forse.");
  // Another night at the same venue.
  assert.equal(rebel("unverified", "Altra festa").certainty, "unverified");
});

test("names in capitals are written normally", () => {
  const nameOf = (name: string) => build({ name })!.event.name;
  assert.equal(nameOf("TOILET ANGELS"), "Toilet Angels");
  assert.equal(nameOf("IL PADRE XXL - XXKINK"), "Il Padre XXL - XXKINK");
  assert.equal(nameOf("THE ORIGINAL"), "The Original");
  for (const name of ["COX", "LOLA", "RebelNight", "Il Padre XXL"])
    assert.equal(nameOf(name), name);
});

test("the event's own page is the source, not a list that also has its date", () => {
  const list = page("Toilet Angels 4 dicembre", { url: "https://list.it/" });
  const own = page("Toilet Angels, venerdì 4 dicembre, con tanti ospiti", {
    url: "https://list.it/angels",
    eventPage: { title: "Toilet Angels", image: null },
  });
  const sources = "https://list.it/\nhttps://list.it/angels";
  assert.equal(
    build({ sources }, text, [list, own])!.event.sourceUrl,
    "https://list.it/angels",
  );
});

test("a list of events isn't a ticket link", () => {
  const ticketUrl = "https://www.ticketnation.it/milano";
  const details = `biglietti: ${ticketUrl}`;
  assert.equal(
    build({ details }, { ...text, ticketUrl })!.event.ticketUrl,
    null,
  );
});

const atVenue = (more: Record<string, string>) =>
  buildCard(
    finding({ ...fields, ...more }),
    text,
    TUESDAY_WINDOW,
    [],
    weeklyNights(TUESDAY_WINDOW),
  )!;

test("another event at the venue of a weekly night keeps its name", () => {
  const show = {
    name: "SuperQueens",
    venue: "Q Club",
    date: "2026-12-05",
    details: "drag show, ticket includes RebelNight",
  };
  for (const start of ["20:00", "22:00"])
    assert.equal(atVenue({ ...show, start }).event.name, "SuperQueens", start);
  // Close to the weekly night's time, or with no time, it is the same night.
  for (const start of ["23:45", "00:00", "00:30", "unknown"])
    assert.equal(atVenue({ ...show, start }).event.name, "RebelNight", start);
  const lunch = {
    name: "Pranzo di Natale",
    venue: "The Beach",
    date: "2026-12-06",
    start: "13:00",
    details: "prima de Il Borgo delle Perse",
  };
  assert.equal(atVenue(lunch).event.name, lunch.name);
});

test("an earlier event at the same venue doesn't hide the weekly night", () => {
  const weekly = weeklyNights(TUESDAY_WINDOW);
  const namesWith = (start: string) =>
    withWeekly(
      [
        atVenue({
          name: "SuperQueens",
          venue: "Q Club",
          date: "2026-12-05",
          start,
        }),
      ],
      weekly,
    ).map(({ name }) => name);
  assert.ok(namesWith("20:00").includes("RebelNight"));
  assert.ok(!namesWith("00:00").includes("RebelNight"));
});

test("acronyms keep their capitals", () => {
  const nameOf = (name: string) => build({ name })!.event.name;
  for (const [name, expected] of [
    ["VIP NIGHT", "VIP Night"],
    ["NYE PARTY", "NYE Party"],
    ["MR BEAR ITALIA", "Mr Bear Italia"],
    ["STRONG PARTY", "Strong Party"],
    ["LGBTQ PARTY", "LGBTQ Party"],
    ["COX PARTY", "COX Party"],
    ["R&B NIGHT", "R&B Night"],
  ] as const)
    assert.equal(nameOf(name), expected);
});

test("a party's own site can be its ticket link", () => {
  const ticketUrl = "https://www.coxparty.it/";
  const details = `biglietti: ${ticketUrl}`;
  assert.equal(
    build({ details }, { ...text, ticketUrl })!.event.ticketUrl,
    ticketUrl,
  );
});
