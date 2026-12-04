import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cardFields,
  fixedCard,
  knownCard,
  UNKNOWN_CARD,
} from "./membership-cards.js";

test("knownCard maps the spellings sources use onto the table", () => {
  assert.equal(knownCard("Arci")?.name, "ARCI");
  assert.equal(knownCard("tessera ARCI 2026")?.name, "ARCI");
  assert.equal(knownCard("tessera Arcigay")?.name, "Arcigay");
  assert.equal(knownCard("Arci Gay")?.name, "Arcigay");
  assert.equal(knownCard("ARCO card")?.name, "ARCO");
  assert.equal(knownCard("AiCS")?.name, "AICS");
  assert.equal(knownCard("tessera Circolo Pippo"), null);
});

test("cardFields fills the note of a known card from the table", () => {
  const card = cardFields("tessera ARCI 2026");
  assert.equal(card.cardNeeded, true);
  assert.equal(card.cardName, "ARCI");
  assert.match(card.cardNote ?? "", /circolo/);
});

test("cardFields keeps a card that is needed but not named", () => {
  assert.deepEqual(cardFields("yes"), {
    cardNeeded: true,
    cardName: null,
    cardNote: null,
  });
  assert.deepEqual(cardFields("yes (riservato ai soci)"), {
    cardNeeded: true,
    cardName: null,
    cardNote: null,
  });
});

test("cardFields reads the name inside a yes", () => {
  assert.equal(cardFields("yes (ARCO)").cardName, "ARCO");
});

test("cardFields says no only for no, and unknown otherwise", () => {
  assert.deepEqual(cardFields("no"), {
    cardNeeded: false,
    cardName: null,
    cardNote: null,
  });
  for (const value of ["unknown", "", undefined, "none"])
    assert.equal(cardFields(value).cardNeeded, null);
});

test("cardFields keeps the name of a card that is not in the table", () => {
  const card = cardFields("tessera Circolo Pippo 2026");
  assert.equal(card.cardNeeded, true);
  assert.equal(card.cardName, "Circolo Pippo");
  assert.equal(card.cardNote, null);
});

test("cardFields prefers the event's own note to the table's", () => {
  const card = cardFields("ARCI", "Da chiedere online tre giorni prima.");
  assert.equal(card.cardNote, "Da chiedere online tre giorni prima.");
  assert.equal(
    cardFields("ARCI", "none").cardNote,
    cardFields("ARCI").cardNote,
  );
});

test("a card without a note in the table has none", () => {
  assert.equal(cardFields("ACSI").cardNote, null);
});

test("a hedge after unknown or none stays unknown", () => {
  for (const value of [
    "unknown (not stated)",
    "unknown (probably ARCO)",
    "none mentioned",
  ])
    assert.deepEqual(cardFields(value), UNKNOWN_CARD, value);
  assert.equal(
    cardFields("ARCI", "none (nothing unusual)").cardNote,
    cardFields("ARCI").cardNote,
  );
});

test("not needed is a no", () => {
  assert.equal(cardFields("not needed").cardNeeded, false);
});

test("members-only words are not a card's name", () => {
  for (const value of [
    "riservato ai soci",
    "members only",
    "tessera associativa",
    "yes, solo soci",
  ])
    assert.deepEqual(
      cardFields(value),
      { cardNeeded: true, cardName: null, cardNote: null },
      value,
    );
});

test("a name after yes is read without brackets too", () => {
  assert.equal(cardFields("yes, ARCO").cardName, "ARCO");
  assert.equal(cardFields("yes - ARCI").cardName, "ARCI");
  assert.equal(
    cardFields("yes, tessera Circolo Pippo").cardName,
    "Circolo Pippo",
  );
});

test("Arci-Gay with a hyphen is Arcigay", () => {
  assert.equal(knownCard("tessera Arci-Gay")?.name, "Arcigay");
});

test("two possible cards are both named, without one note", () => {
  assert.deepEqual(cardFields("ARCO o ARCI"), {
    cardNeeded: true,
    cardName: "ARCO o ARCI",
    cardNote: null,
  });
});

test("fixedCard turns the hand-written values into fields", () => {
  assert.deepEqual(fixedCard(null), UNKNOWN_CARD);
  assert.deepEqual(fixedCard(false), { ...UNKNOWN_CARD, cardNeeded: false });
  assert.equal(fixedCard("ARCO").cardNote, cardFields("ARCO").cardNote);
});
