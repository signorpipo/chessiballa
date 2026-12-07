// The cards the code adds by itself: weekly nights and places.

import assert from "node:assert/strict";
import { test } from "node:test";
import { profileOf } from "./links.js";
import { isUsualNight, placeEvents, venueLinks, withPlaces } from "./places.js";
import { TUESDAY_WINDOW } from "./test-helpers.js";
import { getTimeWindow } from "./time-window.js";
import { weeklyNights } from "./weekly-nights.js";

const names = (utc: string) =>
  weeklyNights(getTimeWindow(new Date(utc))).map(
    ({ date, event }) => `${event.name} ${date}`,
  );

test("every weekly night falls on its own day", () => {
  assert.deepEqual(names("2026-12-01T10:00:00Z"), [
    "Armani/Privé 2026-12-03",
    "One Way 2026-12-05",
    "Botox Matinée 2026-12-05",
    "Contatto 2026-12-05",
    "RebelNight 2026-12-05",
    "Il Borgo delle Perse 2026-12-06",
  ]);
});

test("a night still open at the click is included, a finished one isn't", () => {
  // Sunday 06:00 in Rome: Botox goes on until 09:00, Contatto closed at 05:00.
  const now = names("2026-12-06T05:00:00Z");
  assert.ok(now.includes("Botox Matinée 2026-12-05"));
  assert.ok(!now.includes("Contatto 2026-12-05"));
  assert.ok(now.includes("Contatto 2026-12-12"));
});

test("announced closures are respected", () => {
  // Thursday 24 December.
  const christmas = names("2026-12-22T10:00:00Z");
  assert.ok(!christmas.some((name) => name.startsWith("Armani")));
  assert.ok(christmas.includes("One Way 2026-12-26"));
});

test("fixed cards have unique ids, safe links and a real label", () => {
  const cards = [
    ...weeklyNights(TUESDAY_WINDOW).map(({ event }) => event),
    ...placeEvents("2026-12-01"),
  ];
  assert.equal(new Set(cards.map(({ id }) => id)).size, cards.length);
  for (const card of cards) {
    assert.ok(card.sourceUrl, card.name);
    assert.match(card.sourceUrl, /^https:\/\//, card.name);
    assert.notEqual(card.certainty, "confirmed", card.name);
    assert.ok(card.description, card.name);
  }
});

test("withPlaces replaces a fixed place found again by the agents", () => {
  const [first] = placeEvents("2026-12-01");
  const again = { ...first!, description: "dagli agenti" };
  const events = withPlaces([again], "2026-12-01");
  assert.equal(events.filter(({ id }) => id === first!.id).length, 1);
  assert.equal(events[0]!.description, first!.description);
  // A dated night at that place stays.
  const night = { ...again, isPlace: false };
  assert.ok(withPlaces([night], "2026-12-01").includes(night));
});

test("a place's usual night is recognised by its name", () => {
  const usual = (name: string, venue = "Hot Dog Club Milano") =>
    isUsualNight({ name, venue, place: "no" });
  for (const name of [
    "Sabato Hot Dog",
    "Hot Dog Saturday Night",
    "Hot Dog Club",
  ])
    assert.ok(usual(name), name);
  for (const name of [
    "The Original",
    "Hot Dog Sauna Christmas Party",
    "Hotparty",
  ])
    assert.ok(!usual(name), name);
  // Not one of the fixed places, or not a night.
  assert.ok(!usual("Sabato Gate", "Gate Milano"));
  assert.ok(!usual("Pop Night", "Pop Up Club"));
  assert.ok(!usual("LOLA", "Teatro Lola"));
  assert.ok(usual("Pop Night", "Pop Milano"));
  assert.ok(!isUsualNight({ name: "Depot", venue: "Depot", place: "yes" }));
  assert.ok(!isUsualNight({}));
});

test("RebelNight is in the night between Saturday and Sunday", () => {
  const night = weeklyNights(TUESDAY_WINDOW).find(
    ({ event }) => event.name === "RebelNight",
  )!.event;
  assert.equal(night.startsAt, "2026-12-06T00:00");
  assert.equal(night.endsAt, "2026-12-06T05:00");
  assert.equal(night.certainty, "recurring");
  assert.match(night.details.notes!, /^Notte tra sabato e domenica\./);
});

test("fixed cards say which card they need and how to get it", () => {
  const places = placeEvents("2026-12-01");
  const hotDog = places.find(({ name }) => name === "Hot Dog Club")!;
  assert.equal(hotDog.cardNeeded, true);
  assert.equal(hotDog.cardName, "ARCO");
  assert.ok(hotDog.cardNote);
  const afterline = places.find(({ name }) => name === "Afterline")!;
  assert.equal(afterline.cardNeeded, false);
  assert.equal(afterline.cardName, null);
  const nights = weeklyNights(TUESDAY_WINDOW).map(({ event }) => event);
  assert.equal(
    nights.find(({ name }) => name === "RebelNight")!.cardNeeded,
    null,
  );
  assert.equal(
    nights.find(({ name }) => name === "Contatto")!.cardName,
    "ARCO",
  );
});

test("fixed cards carry a sign-up only where a source says so", () => {
  const nights = weeklyNights(TUESDAY_WINDOW).map(({ event }) => event);
  const named = (name: string) => nights.find((night) => night.name === name)!;
  assert.equal(named("RebelNight").signup, "no");
  assert.equal(named("Il Borgo delle Perse").signup, "optional");
  assert.equal(named("Contatto").signup, null);
  assert.ok(placeEvents("2026-12-01").every(({ signup }) => signup === null));
});

test("fixed links are clean profiles, as the extraction would write them", () => {
  const cards = [
    ...placeEvents("2026-12-01"),
    ...weeklyNights(TUESDAY_WINDOW).map(({ event }) => event),
  ];
  for (const { links } of cards)
    for (const link of links)
      assert.deepEqual(
        { kind: profileOf(link.url)?.kind, url: profileOf(link.url)?.url },
        link,
      );
  const hotDog = cards.find(({ name }) => name === "Hot Dog Club")!;
  assert.ok(hotDog.links.some(({ kind }) => kind === "telegram"));
  const borgo = cards.find(({ name }) => name === "Il Borgo delle Perse")!;
  assert.equal(borgo.organizer, "Lecco Milano");
  assert.ok(cards.every(({ lastEntry }) => lastEntry === null));
});

test("venueLinks finds a fixed place by its name without generic words", () => {
  assert.deepEqual(venueLinks("Hot Dog Club Milano"), venueLinks("Hot Dog"));
  assert.equal(venueLinks("Hot Dog").length, 2);
  assert.deepEqual(venueLinks("Pop Corn"), []);
  assert.deepEqual(venueLinks("Amnesia"), []);
});
