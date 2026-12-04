// Membership cards that members-only clubs (circoli) ask for. The Researcher reports the card
// as the source names it; the code maps the name onto this table and adds how to get the
// card, so no tokens are spent writing the same note on every card.
//
// Rules checked on each network's official site on 2026-12-04 (see docs/decisions.md).
// AICS and ACSI publish no rules for single members, so they have no note.

import type { DanceEvent } from "../shared/event.js";
import { EMPTY_NOTE, plain, UNSURE_ANSWER } from "./text.js";

export type KnownCardName =
  "ARCO" | "Arcigay" | "ARCI" | "AICS" | "ACSI" | "ARCA";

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
  {
    // One club, not a network: Arca Milano, Via Rimini 38 (Le Orrende). Not ARCO.
    // zero.eu: "tessera Arca obbligatoria (vedi sito)"; Techno Airlines: applications online
    // in advance, not at the door. The form (app.arcamilano.eu/onboarding) is linked from
    // https://linktr.ee/arcamilano. Checked 2026-12-04 (ELIA-33).
    name: "ARCA",
    aliases: ["arca"],
    note: "Si chiede online sul sito di Arca prima della serata: alla porta non si fa.",
  },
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

export const OPEN_TO_ALL: CardFields = { ...UNKNOWN_CARD, cardNeeded: false };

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

/** One known card, or several that may apply ("ARCO o ARCI"): then no single note fits. */
function fromTable(cards: KnownCard[], ownNote: string | null): CardFields {
  return {
    cardNeeded: true,
    cardName: cards.map(({ name }) => name).join(" o "),
    cardNote: ownNote ?? (cards.length === 1 ? cards[0]!.note : null),
  };
}

// The Researcher's values, in plain lower case (see `plain`), English or Italian.
/** A source said entry is open to all. */
const OPEN =
  /^\W*(?:no|nope|nessun[ao]?|not (?:needed|required)|non (?:serve|necessari\w*|richiest\w*)|open to (?:all|everyone)|aperto a tutti|free entry|ingresso libero)\b/;
/** Members only, with or without a card's name. */
const MEMBERS = /^\W*(?:yes|si|members?)\b/;
/** Words that say "members only" without naming a card. */
const MEMBERS_ONLY =
  /\b(?:soci|members?|riservat[oa]|only|solo|associativ[oa])\b/;

/** The name after "tessera" ("tessera Komplex 2026"), or null. */
function otherCardName(card: string): string | null {
  const name = (/\btessera\s+(.+)/i.exec(card)?.[1] ?? "")
    .replace(/\b20\d{2}\b|[()[\]{}]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[\s.,;:-]+$/, "")
    .trim();
  return name && !MEMBERS_ONLY.test(plain(name)) ? name : null;
}

/**
 * The card fields from the Researcher's `card` and `card_note` values: a known card's
 * name, "tessera <name>" for another card, "members" (no card named), "no" or "unknown".
 * Anything else, or any doubt, is unknown: "no" and a card's name are never guessed.
 */
export function cardFields(card = "", note = ""): CardFields {
  const text = plain(card);
  if (UNSURE_ANSWER.test(text)) return UNKNOWN_CARD;
  if (OPEN.test(text)) return OPEN_TO_ALL;
  const ownNote = EMPTY_NOTE.test(plain(note)) ? null : note.trim();
  const known = cardsIn(card);
  if (known.length > 0) return fromTable(known, ownNote);
  const other = otherCardName(card);
  if (other) return { cardNeeded: true, cardName: other, cardNote: ownNote };
  if (!MEMBERS.test(text) && !MEMBERS_ONLY.test(text)) return UNKNOWN_CARD;
  // "members", and the note names the card: the note was only there to name it.
  const inNote = cardsIn(ownNote ?? "");
  if (inNote.length === 1) return fromTable(inNote, null);
  return { cardNeeded: true, cardName: null, cardNote: ownNote };
}

/** Fields for the hand-written data: a card's name, false if open to all, null if unknown. */
export function fixedCard(card: KnownCardName | false | null): CardFields {
  if (card === null) return UNKNOWN_CARD;
  if (card === false) return OPEN_TO_ALL;
  return fromTable(
    KNOWN_CARDS.filter(({ name }) => name === card),
    null,
  );
}
