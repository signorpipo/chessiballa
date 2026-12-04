import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cardFields,
  fixedCard,
  OPEN_TO_ALL,
  UNKNOWN_CARD,
} from "./membership-cards.js";

const NEEDED_NO_NAME = { cardNeeded: true, cardName: null, cardNote: null };

test("cardFields maps the spellings sources use onto the table", () => {
  const names = {
    Arci: "ARCI",
    "tessera ARCI 2026": "ARCI",
    "tessera Arcigay": "Arcigay",
    "Arci Gay": "Arcigay",
    "tessera Arci-Gay": "Arcigay",
    "ARCO card": "ARCO",
    "ARCO (AllClubs)": "ARCO",
    AiCS: "AICS",
  };
  for (const [value, name] of Object.entries(names))
    assert.equal(cardFields(value).cardName, name, value);
});

test("cardFields fills the note of a known card from the table", () => {
  const card = cardFields("tessera ARCI 2026");
  assert.equal(card.cardNeeded, true);
  assert.match(card.cardNote ?? "", /circolo/);
  assert.equal(cardFields("ACSI").cardNote, null);
});

test("members only, without a card's name, is needed with no name", () => {
  for (const value of [
    "members",
    "yes",
    "sì",
    "yes (riservato ai soci)",
    "riservato ai soci",
    "members only",
    "tessera associativa",
    "yes, solo soci",
    "yes (name unknown)",
    "Yes - free card at the door",
  ])
    assert.deepEqual(cardFields(value), NEEDED_NO_NAME, value);
});

test("a name after yes or members is read without brackets too", () => {
  assert.equal(cardFields("yes (ARCO)").cardName, "ARCO");
  assert.equal(cardFields("yes, ARCO").cardName, "ARCO");
  assert.equal(cardFields("members - ARCI").cardName, "ARCI");
});

test("another card is named after 'tessera'", () => {
  assert.deepEqual(cardFields("tessera Circolo Pippo 2026"), {
    ...NEEDED_NO_NAME,
    cardName: "Circolo Pippo",
  });
  assert.equal(
    cardFields("yes, tessera Circolo Pippo").cardName,
    "Circolo Pippo",
  );
  assert.equal(cardFields("Tessera Komplex [2026]").cardName, "Komplex");
});

test("no only when entry is open to all", () => {
  for (const value of [
    "no",
    "Nope",
    "not needed",
    "non serve",
    "non richiesta",
    "nessuna",
    "open to all",
    "free entry",
    "ingresso libero",
  ])
    assert.deepEqual(cardFields(value), OPEN_TO_ALL, value);
});

test("anything unclear stays unknown", () => {
  for (const value of [
    "",
    undefined,
    "unknown",
    "none",
    "unknown (not stated)",
    "unknown (probably ARCO)",
    "probably ARCO",
    "ARCO?",
    "none mentioned",
    "not stated",
    "not mentioned on the page",
    "sconosciuto",
    "non specificato",
    "n.a.",
    "maybe",
    "depends",
    "unclear",
  ])
    assert.deepEqual(cardFields(value), UNKNOWN_CARD, String(value));
});

test("the event's own note wins over the table's", () => {
  const table = cardFields("ARCI").cardNote;
  assert.equal(
    cardFields("ARCI", "Da chiedere online tre giorni prima.").cardNote,
    "Da chiedere online tre giorni prima.",
  );
  assert.equal(
    cardFields("ARCI", "- da chiedere online").cardNote,
    "- da chiedere online",
  );
  for (const note of ["none", "none (nothing unusual)", "-", ""])
    assert.equal(cardFields("ARCI", note).cardNote, table, note);
});

test("a card named only in the note is taken from there, with the table's note", () => {
  const card = cardFields(
    "yes",
    "The Depot page says entry is for ARCO circuit members.",
  );
  assert.equal(card.cardName, "ARCO");
  assert.equal(card.cardNote, cardFields("ARCO").cardNote);
});

test("two possible cards are both named, without one note", () => {
  assert.deepEqual(cardFields("ARCO o ARCI"), {
    ...NEEDED_NO_NAME,
    cardName: "ARCO o ARCI",
  });
});

test("fixedCard turns the hand-written values into fields", () => {
  assert.deepEqual(fixedCard(null), UNKNOWN_CARD);
  assert.deepEqual(fixedCard(false), OPEN_TO_ALL);
  assert.deepEqual(fixedCard("ARCO"), cardFields("ARCO"));
});

test("Arca's card is its own, with how to get it", () => {
  const fields = cardFields("tessera Arca obbligatoria");
  assert.equal(fields.cardName, "ARCA");
  assert.match(fields.cardNote ?? "", /online/);
  assert.equal(cardFields("ARCO").cardName, "ARCO");
});
