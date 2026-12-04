// Guest lists and online sign-ups a night needs before you go. Same approach as the card
// fields (membership-cards.ts): the code reads what it can on the event's own page and
// knows what is fixed per venue; the Researcher reports only what a night's page says;
// any doubt is unknown, and "no" needs a source that says so.
//
// Checked on the venues' pages and Instagram on 2026-12-04 (Linear ELIA-33).

import type { DanceEvent, Signup } from "../shared/event.js";
import { EVENT_LIST, NOT_A_PAGE, urlsIn } from "./checks.js";
import { EMPTY_NOTE, hasContact, plain, UNSURE_ANSWER } from "./text.js";

export type SignupFields = Pick<
  DanceEvent,
  "signup" | "signupUrl" | "signupNote"
>;

export const UNKNOWN_SIGNUP: SignupFields = {
  signup: null,
  signupUrl: null,
  signupNote: null,
};

/** A venue's page that lists all its nights, e.g. ".../eventi-serate/". */
const VENUE_LISTING =
  /^https:\/\/[^/]+\/(?:[\w-]+\/)*(?:eventi|events|calendario|programma)[\w-]*\/?$/i;
/** A membership card's form, which belongs to the card, not to the list. */
const CARD_FORM = /\/(?:iscrizione|tesseramento|tessera)\b|widget\.arco\.lgbt/i;

/**
 * The first link in a text that can be shown as the sign-up page, or null. Chats and
 * social sites hold private people's contacts or need a login, and lists of events or a
 * card's form are not the list's page.
 */
function signupLink(text: string): string | null {
  return (
    urlsIn(text).find(
      (url) =>
        !NOT_A_PAGE.test(url) &&
        !EVENT_LIST.test(url) &&
        !VENUE_LISTING.test(url) &&
        !CARD_FORM.test(url),
    ) ?? null
  );
}

// The Researcher's `signup` value, in plain lower case (see `plain`). A bare "yes" only
// says that a list exists.
const REQUIRED = /^\W*(?:required|mandatory|obbligatori[ao])\b/;
const OPTIONAL = /^\W*(?:optional|facoltativ[ao]|yes|si)\b/;
const NO = /^\W*(?:no|nessuna lista|no list[ae]?|not needed|non serve)\b/;

function answer(text: string): Signup | null {
  if (UNSURE_ANSWER.test(text)) return null;
  if (REQUIRED.test(text)) return "required";
  if (OPTIONAL.test(text)) return "optional";
  return NO.test(text) ? "no" : null;
}

/**
 * The sign-up fields from the Researcher's `signup`, `signup_url` and `signup_note`.
 * Anything but a plain "required", "optional" (or "yes") or "no" is unknown. Contacts must
 * already be out of the note.
 */
export function signupFields(signup = "", url = "", note = ""): SignupFields {
  const value = answer(plain(signup));
  if (!value) return UNKNOWN_SIGNUP;
  return {
    signup: value,
    signupUrl: value === "no" ? null : signupLink(url),
    signupNote: EMPTY_NOTE.test(plain(note)) ? null : note.trim(),
  };
}

// What event pages say, line by line (plain lower case). Hot Dog's pages have a fixed
// "Per entrare" box ("Nessuna lista") and a line about the list in the text.
const PAGE_REQUIRED = /\blista obbligatoria\b|\bsolo (?:su|in|con) lista\b/;
const NEGATED = /\b(?:nessun\w*|non|no|senza)\b/;
const PAGE_NO = /^\W*(?:nessuna lista|no liste?)\W*$/;
const PAGE_LIST = /\bin lista\b(?! d.attesa)|\bguest ?list\b/;
const PERK = /\bin lista\b.*\binclus\w*/i;
const TELEGRAM = /\bcanale telegram\b/;

/** "In lista due drink inclusi.": one sentence of the page, with no negation or contact. */
function perkOf(lines: string[]): string | null {
  for (const sentence of lines.flatMap((line) => line.split(/[.!;·|]/))) {
    const perk = sentence.trim();
    if (PERK.test(perk) && !/\bnon\b/i.test(perk) && !hasContact(perk))
      return `${perk[0]!.toUpperCase()}${perk.slice(1)}.`;
  }
  return null;
}

/**
 * Sign-up fields from the event's own page, or null if the page says nothing about a list.
 * A list with no form of its own links to the page, where its contacts are.
 */
export function signupFromPage(
  text: string,
  pageUrl: string,
): SignupFields | null {
  const lines = text.replace(/&middot;/g, "·").split("\n");
  const plainLines = lines.map((line) => plain(line));
  const at = (found: (line: string) => boolean) => plainLines.findIndex(found);
  /** A form linked on the line or the next one. */
  const formNear = (index: number) =>
    signupLink(lines.slice(index, index + 2).join("\n"));

  const required = at(
    (line) => PAGE_REQUIRED.test(line) && !NEGATED.test(line),
  );
  if (required >= 0)
    return {
      signup: "required",
      signupUrl: formNear(required) ?? pageUrl,
      signupNote: "Lista obbligatoria: iscriviti prima della serata.",
    };
  if (at((line) => PAGE_NO.test(line)) >= 0)
    return { signup: "no", signupUrl: null, signupNote: null };
  const list = at((line) => PAGE_LIST.test(line));
  if (list < 0) return null;
  // The perk and the form are often on different lines that both mention the list.
  const form =
    plainLines
      .map((line, i) => (PAGE_LIST.test(line) ? formNear(i) : null))
      .find((link) => link !== null) ?? null;
  const note =
    perkOf(lines) ??
    (TELEGRAM.test(plainLines[list]!)
      ? "Per la lista basta mostrare all'ingresso di essere nel canale Telegram dell'organizzatore."
      : form
        ? "Ci si mette in lista con il modulo online."
        : "Ci si mette in lista con l'organizzatore: i contatti sono sulla pagina della serata.");
  return { signup: "optional", signupUrl: form ?? pageUrl, signupNote: note };
}

/** What is fixed per venue, used when nothing more specific is known. */
const VENUES: { venue: RegExp; fields: SignupFields }[] = [
  {
    // https://www.mainclub.it/: "Un account per entrare in lista, prenotare un tavolo".
    venue: /\bmain club\b/,
    fields: {
      signup: "optional",
      signupUrl: "https://www.mainclub.it/",
      signupNote: "Per mettersi in lista serve un account sul sito del club.",
    },
  },
];

/** The venue's fixed sign-up fields, or unknown. */
export function venueSignup(venue: string): SignupFields {
  const text = plain(venue);
  return VENUES.find((item) => item.venue.test(text))?.fields ?? UNKNOWN_SIGNUP;
}
