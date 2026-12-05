// Text between the agents. The Researcher writes one block per event; our code numbers
// the blocks; the Reviewer answers with short verdicts on those numbers, and our code
// applies them. So the Reviewer doesn't copy every event (slow and paid as output).

import { cleanName } from "./text.js";

export type Finding = {
  id: number;
  /** The Researcher's `field: value` lines. */
  block: string;
  /** Null until the Reviewer has judged it. */
  verdict: { certainty: string; reason: string } | null;
};

const FIELDS = [
  "name",
  "kind",
  "place",
  "hours",
  "venue",
  "address",
  "town",
  "date",
  "start",
  "end",
  "price",
  "card",
  "card_note",
  "signup",
  "signup_url",
  "signup_note",
  "last_entry",
  "organizer",
  "evidence",
  "sources",
  "checked",
  "image",
  "djs",
  "details",
];
/** Where a merged duplicate starts inside a block. */
const ALSO = "same event, also reported as:";
const FIELD_LINE = new RegExp(`^(${FIELDS.join("|")}):\\s*(.*)$`);

// Agents write plain text, but may add markdown (bold, headings, list markers).
const NOTHING = /^(none|nessun[oa]?|-|—)\.?$/i;

function stripMarkdown(line: string): string {
  return line
    .replace(/^\s*(#+|[-*]|\d+[.)])\s+/, "")
    .replace(/[*_`]/g, "")
    .trim();
}

/** A heading line in capitals, whatever markdown is around it: "**KEPT**", "## Leads:". */
function headingName(line: string): string {
  return line
    .replace(/[#*`:]/g, "")
    .trim()
    .replace(/[ -]/g, "_")
    .toUpperCase();
}

/** Splits the Researcher's answer into numbered events and the text after them. */
export function parseFindings(text: string): {
  findings: Finding[];
  notes: string;
} {
  const findings: Finding[] = [];
  const notes: string[] = [];
  let block: string[] | null = null;
  const close = () => {
    const content = block?.join("\n").trim();
    if (content) {
      const id = findings.length + 1;
      findings.push({ id, block: content, verdict: null });
    }
    block = null;
  };
  for (const line of text.split("\n")) {
    // Without a colon, or an empty "end:" field would close the block.
    const isEnd = line.replace(/[#*`]/g, "").trim() === "END";
    if (headingName(line) === "EVENT") {
      close();
      block = [];
    } else if (
      isEnd ||
      (block && /^(Scartat|Leads|Big upcoming)/i.test(stripMarkdown(line)))
    ) {
      close();
      if (!isEnd) notes.push(line);
    } else if (block) {
      block.push(line);
    } else {
      notes.push(line);
    }
  }
  close();
  return { findings, notes: notes.join("\n").trim() };
}

/** Lines the Researcher set aside, written in Italian as "Scartat...". */
export function discardLines(text: string): string[] {
  return text
    .split("\n")
    .map(stripMarkdown)
    .filter((line) => /^Scartat[aoie]\b/.test(line));
}

/** Only words that lead to a start time may stand before it: not "closed" or "until". */
const USUAL_TIME =
  /^unknown\b.*\b(?:usually|usual|weekly)\b(?:[ :,]+(?:pattern|start|time|is|from|at|on|(?:mon|tues|wednes|thurs|fri|satur|sun)days?))*[ :,]+(\d{1,2}[:.]\d{2})/i;

/** A block's fields; a merged duplicate's fields are left out. */
export function fieldsOf(block: string): Partial<Record<string, string>> {
  const fields: Partial<Record<string, string>> = {};
  let current = "";
  for (const line of block.split(`\n${ALSO}`)[0]!.split("\n")) {
    const match = FIELD_LINE.exec(line.replace(/[*`]/g, "").trim());
    if (match) {
      current = match[1]!;
      fields[current] = match[2]!.trim();
    } else if (current) {
      fields[current] = `${fields[current]}\n${line.trim()}`.trim();
    }
  }
  for (const key of ["name", "venue"])
    if (fields[key]) fields[key] = cleanName(fields[key]);
  // Keep the value when an agent adds a comment: "yes (bar)", "2026-12-05 (Saturday)".
  for (const key of ["kind", "place", "evidence"])
    if (fields[key]) fields[key] = /^\w*/.exec(fields[key].toLowerCase())![0];
  const date = /\d{4}-\d{2}-\d{2}/.exec(fields.date ?? "");
  if (date) fields.date = date[0];
  // "unknown (weekly pattern: from 23:30)": the usual time is better than none.
  const usual = USUAL_TIME.exec(fields.start ?? "")?.[1];
  if (usual) fields.start = `${usual} (usual)`;
  if (/^usual|^\D{0,12}\d{1,2}[:.]\d{2} *\(usual/i.test(fields.start ?? ""))
    fields.usual_start = "yes";
  for (const key of ["start", "end"]) {
    const time = /^(?!unknown)\D{0,12}(\d{1,2})[:.](\d{2})/i.exec(
      fields[key] ?? "",
    );
    if (time) fields[key] = `${time[1]}:${time[2]}`;
  }
  return fields;
}

/** Findings as the Reviewer sees them, with number and code checks. */
export function describeFindings(
  findings: Finding[],
  checks: Map<number, string[]>,
): string {
  return findings
    .map(({ id, block }) => {
      const notes = (checks.get(id) ?? []).map((note) => `\n- ${note}`);
      const checked = notes.length > 0 ? `\ncode checks:${notes.join("")}` : "";
      return `[${id}]\n${block}${checked}`;
    })
    .join("\n\n");
}

/** Kept findings as the Formatter sees them. */
export function describeKept(findings: Finding[]): string {
  return findings.map(({ id, block }) => `[${id}]\n${block}`).join("\n\n");
}

/**
 * Applies the Reviewer's answer. An event it doesn't mention is kept as `unverified`,
 * so nothing disappears silently.
 */
export function applyReview(
  text: string,
  findings: Finding[],
): {
  kept: Finding[];
  discarded: string[];
  hidden: Hidden[];
} {
  const sections = splitSections(text);
  const byId = new Map(findings.map((item) => [item.id, { ...item }]));
  const order = findings.map((item) => item.id);
  const removed = new Set<number>();
  const keptIds = new Set<number>();

  let current: Finding | undefined;
  for (const rawLine of sections.KEPT) {
    const line = rawLine
      .replace(/[*`]/g, "")
      .replace(/^\s*-\s+/, "")
      .trim();
    const verdict =
      /^\[?\s*(\d+(?:\s*[+,]\s*\d+)*)\s*\]?[^\p{L}]*(confirmed|recurring|unverified)[^\p{L}\d"'«“]*(.*)$/iu.exec(
        line,
      );
    if (verdict) {
      const ids = numbers(verdict[1]).filter((id) => byId.has(id));
      current = byId.get(ids[0] ?? -1);
      if (!current) continue;
      current.verdict = {
        certainty: verdict[2]!.toLowerCase(),
        reason: verdict[3]!.trim(),
      };
      keptIds.add(current.id);
      for (const id of ids.slice(1)) {
        if (id === current.id || removed.has(id)) continue;
        current.block += `\n${ALSO}\n${byId.get(id)!.block}`;
        removed.add(id);
      }
      continue;
    }
    // A corrected field under a verdict, e.g. "date: 2026-12-05".
    const field = FIELD_LINE.exec(line);
    if (field && current)
      current.block = setField(current.block, field[1]!, field[2]!);
  }

  const discarded: string[] = [];
  for (const rawLine of sections.DISCARDED) {
    const line = stripMarkdown(rawLine);
    if (!line || NOTHING.test(line)) continue;
    const match = /^\[([\d\s+,]+)\][\s|:\-–—]*(.*)$/.exec(line);
    const ids = match ? numbers(match[1]) : [];
    const dropped = ids.filter((id) => !keptIds.has(id));
    for (const id of dropped) removed.add(id);
    // Not a line about events that are kept after all.
    if (ids.length === 0 || dropped.length > 0)
      discarded.push(match ? match[2]! : line);
  }

  const kept = order
    .filter((id) => !removed.has(id))
    .map((id) => {
      const item = byId.get(id)!;
      item.verdict ??= { certainty: "unverified", reason: "Da verificare." };
      return item;
    });
  return {
    kept,
    discarded,
    hidden: sections.HIDE.map(parseHidden).filter((item) => item !== null),
  };
}

/** A fixed card (weekly night or place) that the Reviewer wants out of this run. */
export type Hidden = {
  name: string;
  /** One evening, or null for the whole window. */
  date: string | null;
  reason: string;
};

/** "Contatto | 2026-12-05 | Chiuso per ferie", or "all" instead of the date. */
function parseHidden(rawLine: string): Hidden | null {
  const [name, date, reason] = stripMarkdown(rawLine)
    .split("|")
    .map((part) => part.trim());
  if (!name || !date || !reason) return null;
  if (!/^(all|\d{4}-\d{2}-\d{2})$/i.test(date)) return null;
  return { name, date: /^all$/i.test(date) ? null : date, reason };
}

function numbers(text = ""): number[] {
  return (text.match(/\d+/g) ?? []).map(Number);
}

/** Splits the Reviewer's answer into its sections. */
function splitSections(text: string) {
  const sections = {
    KEPT: [] as string[],
    DISCARDED: [] as string[],
    HIDE: [] as string[],
  };
  let current: keyof typeof sections | null = null;
  let hasKept = false;
  for (const line of text.split("\n")) {
    const heading = headingName(line);
    if (heading in sections) {
      current = heading as keyof typeof sections;
      hasKept ||= current === "KEPT";
    } else if (/^(FOLLOW_UP|NOTES?|LEADS?)$/.test(heading)) {
      current = null;
    } else if (current) {
      sections[current].push(line);
    }
  }
  if (!hasKept) throw new Error("reviewer: answer has no KEPT section");
  return sections;
}

/** Replaces a field (which may span several lines), or adds it. */
export function setField(block: string, name: string, value: string): string {
  const [own, ...merged] = block.split(`\n${ALSO}`);
  if (merged.length > 0)
    return [setField(own!, name, value), ...merged].join(`\n${ALSO}`);
  const lines = block.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`${name}:`));
  if (start === -1) return `${block}\n${name}: ${value}`;
  let end = start + 1;
  while (end < lines.length && !FIELD_LINE.test(lines[end]!)) end++;
  lines.splice(start, end - start, `${name}: ${value}`);
  return lines.join("\n");
}
