// Text between the agents. The Researcher writes one block per event; our code numbers
// the blocks; the Reviewer answers with short verdicts on those numbers, and our code
// applies them. So the Reviewer doesn't copy every event (slow and paid as output).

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
  "arco_card",
  "evidence",
  "sources",
  "checked",
  "image",
  "djs",
  "details",
];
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
export function parseFindings(
  text: string,
  firstId: number,
): { findings: Finding[]; notes: string } {
  const findings: Finding[] = [];
  const notes: string[] = [];
  let block: string[] | null = null;
  const close = () => {
    const content = block?.join("\n").trim();
    if (content) {
      const id = firstId + findings.length;
      findings.push({ id, block: content, verdict: null });
    }
    block = null;
  };
  for (const line of text.split("\n")) {
    const heading = headingName(line);
    if (heading === "EVENT") {
      close();
      block = [];
    } else if (
      heading === "END" ||
      (block && /^(Scartat|Leads|Big upcoming)/i.test(stripMarkdown(line)))
    ) {
      close();
      if (heading !== "END") notes.push(line);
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

/** Findings as the Reviewer sees them, with their number and any earlier verdict. */
export function describeFindings(findings: Finding[]): string {
  return findings
    .map(({ id, block, verdict }) => {
      const earlier = verdict
        ? `\nearlier verdict: ${verdict.certainty} | ${verdict.reason}`
        : "";
      return `[${id}]\n${block}${earlier}`;
    })
    .join("\n\n");
}

/** Kept findings as the Formatter sees them. */
export function describeKept(findings: Finding[]): string {
  return findings
    .map(
      ({ block, verdict }) =>
        `${block}\ncertainty: ${verdict?.certainty}\ncertainty_reason: ${verdict?.reason}`,
    )
    .join("\n\n");
}

/**
 * Applies the Reviewer's answer. An event it doesn't mention is kept: with its earlier
 * verdict in a follow-up round, else as `unverified`, so nothing disappears silently.
 */
export function applyReview(
  text: string,
  findings: Finding[],
): { kept: Finding[]; discarded: string[]; followUp: string } {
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
      /^\[?\s*(\d+(?:\s*[+,]\s*\d+)*)\s*\]?\W*(confirmed|recurring|unverified)\W*(.*)$/i.exec(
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
        current.block += `\nsame event, also reported as:\n${byId.get(id)!.block}`;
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
    const match = /^\[([\d\s+,]+)\]\W*(.*)$/.exec(line);
    for (const id of match ? numbers(match[1]) : [])
      if (!keptIds.has(id)) removed.add(id);
    discarded.push(match ? match[2]! : line);
  }

  const kept = order
    .filter((id) => !removed.has(id))
    .map((id) => {
      const item = byId.get(id)!;
      item.verdict ??= { certainty: "unverified", reason: "Da verificare." };
      return item;
    });
  const followUp = sections.FOLLOW_UP.map(stripMarkdown).filter(Boolean);
  return {
    kept,
    discarded,
    followUp: followUp.every((line) => NOTHING.test(line))
      ? ""
      : sections.FOLLOW_UP.join("\n").trim(),
  };
}

function numbers(text = ""): number[] {
  return (text.match(/\d+/g) ?? []).map(Number);
}

/** Splits the Reviewer's answer into its KEPT, DISCARDED and FOLLOW_UP sections. */
function splitSections(text: string) {
  const sections = {
    KEPT: [] as string[],
    DISCARDED: [] as string[],
    FOLLOW_UP: [] as string[],
  };
  let current: keyof typeof sections | null = null;
  let hasKept = false;
  for (const line of text.split("\n")) {
    const heading = headingName(line);
    if (heading in sections) {
      current = heading as keyof typeof sections;
      hasKept ||= current === "KEPT";
    } else if (current) {
      sections[current].push(line);
    }
  }
  if (!hasKept) throw new Error("reviewer: answer has no KEPT section");
  return sections;
}

/** Replaces a field (which may span several lines), or adds it. */
function setField(block: string, name: string, value: string): string {
  const lines = block.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`${name}:`));
  if (start === -1) return `${block}\n${name}: ${value}`;
  let end = start + 1;
  while (end < lines.length && !FIELD_LINE.test(lines[end]!)) end++;
  lines.splice(start, end - start, `${name}: ${value}`);
  return lines.join("\n");
}
