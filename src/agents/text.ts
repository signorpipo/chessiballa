// Small text helpers.

import { addDays, weekdayName, type NightTimes } from "./dates.js";

/** Lower case, without accents or decorative Unicode letters. */
export function plain(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** A name without emoji, decorative Unicode letters or a comment in brackets. */
export function cleanName(name: string): string {
  return name
    .normalize("NFKC")
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "")
    .replace(/(?<=\S)\s*\([^()]*\)\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function slug(text: string): string {
  return plain(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Same name, or one inside the other: "Contatto" and "Contatto Club". */
export function sameName(a: string, b: string): boolean {
  const first = slug(a);
  const second = slug(b);
  if (!first || !second) return false;
  return (
    `-${first}-`.includes(`-${second}-`) || `-${second}-`.includes(`-${first}-`)
  );
}

/** Adds "Notte tra sabato e domenica." to a night that starts after midnight. */
export function midnightNote(
  date: string,
  times: NightTimes,
  notes: string | null,
): string | null {
  if (!times.afterMidnight) return notes;
  const note = `Notte tra ${weekdayName(date)} e ${weekdayName(addDays(date, 1))}.`;
  return notes ? `${note} ${notes}` : note;
}

// Contacts on the organisers' pages are often private people's.
const DATE = /\b[0-3]?\d[./-][01]?\d[./-]20\d{2}\b/g;
const EMAIL = /\S+@\S+\.\w/;
/** A foreign number ("+44 ..."), or an Italian one: mobiles start with 3, others with 0. */
const PHONE =
  /(?:\+|\b00)\d[\d .-]{7,}\d|(?<![\d:.,/-])(?:3\d{2}|0\d{1,3})(?:[ .-]?\d{2,8}){1,4}(?![\d:€/])/g;

export function hasContact(text: string): boolean {
  const phones = text.replace(DATE, "").match(PHONE) ?? [];
  return (
    EMAIL.test(text) ||
    phones.some((phone) => phone.replace(/\D/g, "").length >= 8)
  );
}

/** The text without the sentences that hold a phone number or an email address. */
export function withoutContacts(text: string): string {
  return text
    .split(/(?<=[.;!?])\s+/)
    .filter((sentence) => !hasContact(sentence))
    .join(" ");
}

// Agents' short answers ("card", "signup"), in plain lower case (see `plain`), English or
// Italian.
/**
 * Unknown, or a guess: "unknown", "unknown (probably ARCO)", "ARCO?", "not stated",
 * "no info", "no list mentioned".
 */
export const UNSURE_ANSWER =
  /^\W*(?:(?:unknown|none|n\/a|n\.?\s?a|sconosciut\w*)\b|$)|\b(?:probabl\w*|probabil\w*|maybe|forse|unclear|depends|dipende|not (?:stated|mentioned|specified|clear|found)|non (?:specificat|indicat|chiar|trovat)\w*)\b|\b(?:no|nessun\w*) (?:info\w*|mention\w*|data|detail\w*|dettagl\w*)\b|\b(?:no|nessun\w*) \w+ (?:mentioned|stated|found|indicat\w*)\b|\?/;
/** A note that says nothing: "none", "none (nothing unusual)", "-". */
export const EMPTY_NOTE = /^\W*(?:(?:unknown|none|nessun[ao]?|n\/a)\b|$)/;
