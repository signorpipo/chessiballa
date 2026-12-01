import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyReview,
  describeFindings,
  discardLines,
  fieldsOf,
  parseFindings,
} from "./review.js";
import { finding } from "./test-helpers.js";

// --- The Researcher's answer ---

test("parseFindings numbers the blocks and keeps the notes", () => {
  const text =
    "EVENT\nname: A\nend:\nprice: 10\nEND\n\n**EVENT**\nname: B\nEND\n\nScartata C: chiusa\nLeads:\n- D";
  const { findings, notes } = parseFindings(text);
  assert.deepEqual(
    findings.map(({ id, block }) => [id, fieldsOf(block).name]),
    [
      [1, "A"],
      [2, "B"],
    ],
  );
  // An empty "end:" field doesn't close the block.
  assert.equal(fieldsOf(findings[0]!.block).price, "10");
  assert.match(notes, /Scartata C/);
  assert.match(notes, /Leads/);
});

test("parseFindings survives a block without END", () => {
  const { findings, notes } = parseFindings(
    "EVENT\nname: A\nEVENT\nname: B\nScartate:\n- C",
  );
  assert.equal(findings.length, 2);
  assert.match(notes, /Scartate/);
});

test("discardLines finds the lines for the live log", () => {
  const text = "- Scartata La Boum: chiusa\nScartati X e Y: fuori zona\nAltro";
  assert.deepEqual(discardLines(text), [
    "Scartata La Boum: chiusa",
    "Scartati X e Y: fuori zona",
  ]);
});

test("fieldsOf reads values that span lines or carry comments", () => {
  const fields = fieldsOf(
    "**name**: RebelNight (with SuperQueens)\nvenue: Main Club (with Club 44)\nkind: Dance night\nplace: no (a club)\ndate: 2026-12-05 (Saturday)\nstart: from 23.30\nend: 05:00 or later\nsources:\nhttps://a.it/\nhttps://b.it/",
  );
  assert.equal(fields.name, "RebelNight");
  assert.equal(fields.venue, "Main Club");
  assert.equal(fields.kind, "dance");
  assert.equal(fields.place, "no");
  assert.equal(fields.date, "2026-12-05");
  assert.equal(fields.start, "23:30");
  assert.equal(fields.end, "05:00");
  assert.equal(fields.sources, "https://a.it/\nhttps://b.it/");
});

test("fieldsOf uses the usual start time and says so", () => {
  const start = (text: string) => {
    const fields = fieldsOf(`start: ${text}`);
    return [fields.start, fields.usual_start];
  };
  for (const text of [
    "23:30 (usual)",
    "unknown (weekly pattern: from 23:30, per the directory)",
    "unknown (usually 23:30-05:00)",
    "unknown (weekly pattern: Friday from 23:30)",
    "unknown (usual start time is 23:30)",
    "usually 23:30",
  ])
    assert.deepEqual(start(text), ["23:30", "yes"], text);
  // An announced time, and times that aren't the start.
  assert.deepEqual(start("20:00 (doors; show usually 22:00)"), [
    "20:00",
    undefined,
  ]);
  for (const text of [
    "unknown",
    "unknown (last time weekly, closed 05:00)",
    "unknown (weekly until 05:00)",
  ])
    assert.deepEqual(start(text), [text, undefined]);
});

// --- The Reviewer's answer ---

const review = (kept: string, more = "") =>
  `KEPT\n${kept}\n\nDISCARDED\n${more || "none"}\n\nHIDE\nnone`;
const three = () => [
  finding({ name: "A", date: "2026-12-04" }, 1),
  finding({ name: "B", date: "2026-12-05" }, 2),
  finding({ name: "C", date: "2026-12-05" }, 3),
];

test("applyReview gives verdicts and corrects fields", () => {
  const { kept } = applyReview(
    review(
      "[1] confirmed | Annunciata\ndate: 2026-12-03\n[2] recurring | Ogni sabato\n[3] unverified | Forse",
    ),
    three(),
  );
  assert.deepEqual(
    kept.map(({ verdict }) => verdict!.certainty),
    ["confirmed", "recurring", "unverified"],
  );
  assert.equal(kept[0]!.verdict!.reason, "Annunciata");
  assert.equal(fieldsOf(kept[0]!.block).date, "2026-12-03");
});

test("applyReview reads verdicts written with markdown", () => {
  const { kept } = applyReview(
    review("- **[1]** **confirmed** – È annunciata\n2. recurring | x"),
    three(),
  );
  assert.deepEqual(kept[0]!.verdict, {
    certainty: "confirmed",
    reason: "È annunciata",
  });
  assert.equal(kept[1]!.verdict!.certainty, "recurring");
});

test("applyReview merges duplicates into the first number", () => {
  const { kept } = applyReview(
    review("[2+3] confirmed | Stessa serata\n[1] confirmed | x"),
    three(),
  );
  assert.deepEqual(
    kept.map(({ id }) => id),
    [1, 2],
  );
  assert.match(kept[1]!.block, /same event, also reported as:[\s\S]*name: C/);
  assert.equal(fieldsOf(kept[1]!.block).name, "B");
});

test("applyReview drops discarded events, but never one it also kept", () => {
  const { kept, discarded } = applyReview(
    review(
      "[1] confirmed | x",
      "[1] Scartata A: errore\n[2] Scartata B: chiusa",
    ),
    three(),
  );
  assert.deepEqual(
    kept.map(({ id }) => id),
    [1, 3],
  );
  assert.deepEqual(discarded, ["Scartata B: chiusa"]);
});

test("an event the Reviewer forgets is kept as unverified", () => {
  const { kept } = applyReview(review("[1] confirmed | x"), three());
  assert.equal(kept.length, 3);
  assert.equal(kept[2]!.verdict!.certainty, "unverified");
});

test("applyReview ignores numbers that don't exist", () => {
  const { kept } = applyReview(review("[9] confirmed | x"), three());
  assert.equal(kept.length, 3);
});

test("applyReview reads HIDE", () => {
  const { hidden } = applyReview(
    "KEPT\n[1] confirmed | x\nHIDE\nContatto | 2026-12-05 | Chiuso per ferie\nEuforia | all | Chiuso\nBoh | ieri | x",
    three(),
  );
  assert.deepEqual(hidden, [
    { name: "Contatto", date: "2026-12-05", reason: "Chiuso per ferie" },
    { name: "Euforia", date: null, reason: "Chiuso" },
  ]);
});

test("applyReview refuses an answer without KEPT", () => {
  assert.throws(() => applyReview("Ecco la lista", three()), /KEPT/);
});

test("describeFindings shows the code checks", () => {
  const item = finding({ name: "A" }, 7, {
    certainty: "recurring",
    reason: "x",
  });
  const text = describeFindings([item], new Map([[7, ["nota"]]]));
  assert.match(text, /^\[7\]/);
  assert.match(text, /code checks:\n- nota/);
});

test("a kept event is never announced as discarded", () => {
  const { discarded } = applyReview(
    review(
      "[1] confirmed | x",
      "[1] correzione: nessuna\n[1+2] Scartata B: doppia",
    ),
    three(),
  );
  assert.deepEqual(discarded, ["Scartata B: doppia"]);
});

test("sections the Reviewer shouldn't write are ignored", () => {
  const { hidden } = applyReview(
    "KEPT\n[1] confirmed | x\nHIDE\nnone\n**FOLLOW_UP**\n1. Contatto | all | cercare",
    three(),
  );
  assert.deepEqual(hidden, []);
});
