// Membership cards that members-only clubs (circoli) ask for. The Researcher reports the card
// as the source names it; the code maps the name onto this table and adds how to get the
// card, so no tokens are spent writing the same note on every card.
//
// Rules checked on each network's official site on 2026-12-04 (see docs/decisions.md).
// AICS and ACSI publish no rules for single members, so they have no note.

import type { DanceEvent } from "../shared/event.js";
import { plain } from "./text.js";

export type KnownCardName = "ARCO" | "Arcigay" | "ARCI" | "AICS" | "ACSI";

type KnownCard = {
  name: KnownCardName;
  /** Spellings: lower-case words, matched as whole words. */
  aliases: string[];
  /** How to get it, in Italian; null if not checked. */
  note: string | null;
};

const KNOWN_CARDS: KnownCard[] = [
  {
    name: "ARCO",
    aliases: ["arco"],
    // https://www.arco.lgbt/en/cards/ and the ARCO statute, art. 3.
    note: "Si fa all'ingresso di un club ARCO con un documento e viene rilasciata subito; il prezzo lo decide il club. La AllClubs vale un anno in tutti i club ARCO.",
  },
  {
    // Before ARCI: its match is taken out first, so "arci gay" is not also ARCI.
    name: "Arcigay",
    aliases: ["arcigay", "arci gay"],
    // https://www.arcigay.it/en/tesseramento/
    note: "Si chiede online o in una sede Arcigay: almeno 10 € l'anno, vale 365 giorni. Di solito vale anche nei circoli ARCI.",
  },
  {
    name: "ARCI",
    aliases: ["arci"],
    // https://www.arci.it/diventa-socio/
    note: "Va chiesta al circolo, che deve approvarla: alcuni accettano la domanda online, ma si ritira al circolo e non esistono tessere giornaliere. Conviene chiederla prima. Vale in tutti i circoli ARCI fino al 30 settembre.",
  },
  { name: "AICS", aliases: ["aics"], note: null },
  { name: "ACSI", aliases: ["acsi"], note: null },
];

export type CardFields = Pick<
  DanceEvent,
  "cardNeeded" | "cardName" | "cardNote"
>;

export const UNKNOWN_CARD: CardFields = {
  cardNeeded: null,
  cardName: null,
  cardNote: null,
};

/** The table's cards named in a text, in table order. */
function cardsIn(text: string): KnownCard[] {
  // " arci gay " for "Arci-Gay": words between spaces, so aliases match whole words.
  let words = ` ${plain(text).replace(/[^a-z0-9]+/g, " ")} `;
  return KNOWN_CARDS.filter((card) => {
    const alias = card.aliases.find((name) => words.includes(` ${name} `));
    if (alias) words = words.replaceAll(` ${alias} `, " ");
    return alias !== undefined;
  });
}

/** The table's card for a name as sources write it ("tessera ARCI 2026"), or null. */
export function knownCard(name: string): KnownCard | null {
  return cardsIn(name)[0] ?? null;
}

/** A value that says nothing, even with a comment: "unknown (probably ARCO)". */
const NOTHING = /^\W*(?:(?:unknown|none|n\/a)\b|-|$)/i;
const NO = /^\W*(no|not)\b/i;
const YES = /^\W*yes\b\W*/i;
/** Words that say "members only" without naming a card. */
const MEMBERS_ONLY =
  /\b(soci|members?|riservat[oa]|only|solo|associativ[oa])\b/i;
/** Words around a card's name that are not the name. */
const FILLER = /\b(tessera|card|membership)\b|\b20\d{2}\b|[()]/gi;

/**
 * The card fields from the Researcher's `card` and `card_note` values: "no", "unknown",
 * "yes" (members only, no card named) or the card's name.
 */
export function cardFields(card = "", note = ""): CardFields {
  if (NOTHING.test(card)) return UNKNOWN_CARD;
  if (NO.test(card)) return { ...UNKNOWN_CARD, cardNeeded: false };
  const ownNote = NOTHING.test(note) ? null : note.trim();
  const known = cardsIn(card);
  if (known.length > 0)
    return {
      cardNeeded: true,
      cardName: known.map(({ name }) => name).join(" o "),
      // Two possible cards: no single note fits.
      cardNote: ownNote ?? (known.length === 1 ? known[0]!.note : null),
    };
  // A name the source gave; "riservato ai soci" names no card.
  const name = card.replace(YES, "").replace(FILLER, "").replace(/\s+/g, " ");
  return {
    cardNeeded: true,
    cardName: MEMBERS_ONLY.test(name) ? null : name.trim() || null,
    cardNote: ownNote,
  };
}

/** Fields for the hand-written data: a card's name, false if open to all, null if unknown. */
export function fixedCard(card: KnownCardName | false | null): CardFields {
  if (card === null) return UNKNOWN_CARD;
  if (card === false) return { ...UNKNOWN_CARD, cardNeeded: false };
  return cardFields(card);
}
