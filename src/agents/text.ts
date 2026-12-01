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
