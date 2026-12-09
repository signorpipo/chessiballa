import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sampleLog from "../../server/sample-data/log.json" with { type: "json" };
import type { DanceEvent } from "../../shared/event.js";
import {
  DISCARD_REASONS,
  RUN_ERROR_CODES,
  type AgentRole,
  type DiscardReason,
  type LoggedProgress,
  type RunErrorCode,
} from "../../shared/progress.js";
import { logLines, type LogLine } from "./log-lines.js";
import phrases from "./phrases.json" with { type: "json" };
import { sampleEvent, samplePlace } from "../data/test-helpers.js";

const SEED = "2026-12-05T19:32";

const stage = (role: AgentRole, ms = 0): LoggedProgress => ({
  type: "stage",
  role,
  ms,
});
const search = (query: string, ms = 1): LoggedProgress => ({
  type: "search",
  role: "researcher",
  query,
  ms,
});
const fetch = (url: string, ms = 2): LoggedProgress => ({
  type: "fetch",
  role: "researcher",
  url,
  ms,
});
const toolError = (target: string, ms = 3): LoggedProgress => ({
  type: "tool_error",
  role: "researcher",
  tool: "web_fetch",
  target,
  errorCode: "unavailable",
  ms,
});
const discard = (
  text: string,
  reason?: DiscardReason,
  ms = 4,
): LoggedProgress => ({ type: "discard", role: "reviewer", text, reason, ms });
const error = (
  code: RunErrorCode,
  retryable: boolean,
  ms = 5,
): LoggedProgress => ({ type: "error", code, retryable, ms });
const done = (ms = 6): LoggedProgress => ({ type: "done", events: 0, ms });

/** The only line a one-entry log produces. */
const only = (entry: LoggedProgress, events: DanceEvent[] = []): LogLine => {
  const lines = logLines([entry], events, SEED);
  assert.equal(lines.length, 1);
  return lines[0]!;
};

const nights = (count: number) =>
  Array.from({ length: count }, (_, i) => sampleEvent({ id: `n${i}` }));

test("stages say which agent starts, with a phrase from its group", () => {
  const cases = [
    ["researcher", "Comincio la ricerca", phrases.start],
    ["reviewer", "Passo alla selezione", phrases.review],
    ["formatter", "Preparo le schede", phrases.format],
  ] as const;
  for (const [role, text, group] of cases) {
    const line = only(stage(role, 7));
    assert.equal(line.text, text);
    assert.equal(line.ms, 7);
    assert.ok(group.includes(line.phrase!), `${role}: ${line.phrase}`);
  }
});

test("a search shows its query, with a search phrase", () => {
  const line = only(search("serata gay Milano", 9));
  assert.deepEqual(
    { ms: line.ms, text: line.text },
    { ms: 9, text: "Cerco «serata gay Milano»" },
  );
  assert.ok(phrases.search.includes(line.phrase!));
});

test("a fetch shows the host without www, never the full URL", () => {
  const line = only(fetch("https://www.example.org/club/page?x=1"));
  assert.equal(line.text, "Leggo il sito example.org");
  assert.equal(line.phrase, undefined);
  assert.equal(only(fetch("not a url")).text, "Leggo un sito");
});

test("only about one fetch in 15 gets a phrase", () => {
  const log = Array.from({ length: 45 }, (_, i) =>
    fetch(`https://site${i}.example/`),
  );
  const lines = logLines(log, [], SEED);
  assert.equal(lines.length, 45);
  const withPhrase = lines.flatMap((line, i) => (line.phrase ? [i] : []));
  assert.deepEqual(withPhrase, [14, 29, 44]);
  for (const i of withPhrase)
    assert.ok(phrases.search.includes(lines[i]!.phrase!));
});

test("fetch_done, search_done and other tools add no line", () => {
  const log: LoggedProgress[] = [
    {
      type: "fetch_done",
      role: "researcher",
      url: "https://a.example/",
      title: null,
      ms: 1,
    },
    { type: "search_done", role: "researcher", query: "x", results: 3, ms: 2 },
    { type: "other_tool", role: "researcher", name: "code", ms: 3 },
  ];
  assert.deepEqual(logLines(log, [], SEED), []);
});

test("a tool error names the host when the target is a URL", () => {
  const line = only(toolError("https://www.example.net/a/b"));
  assert.equal(line.text, "Non riesco ad aprire example.net");
  assert.ok(phrases.trouble.includes(line.phrase!));
  assert.equal(only(toolError("serata gay")).text, "Una ricerca non è andata");
});

test("a discard drops 'Scartata', with a phrase only when it has a reason", () => {
  const withReason = only(
    discard("Scartata Velluto: fuori zona.", "outOfArea"),
  );
  assert.equal(withReason.text, "Velluto: fuori zona.");
  assert.equal(withReason.phrase, phrases.discard.outOfArea[0]);
  const free = only(discard("Scartata nottata: solo show."));
  assert.equal(free.text, "Nottata: solo show.");
  assert.equal(free.phrase, undefined);
});

test("a long discard is cut at a word boundary with an ellipsis", () => {
  const words = "parola ".repeat(30);
  const line = only(discard(`Scartata Velluto: ${words}`));
  assert.ok(line.text.endsWith("…"), line.text);
  assert.ok(line.text.length <= 91, `${line.text.length}`);
  assert.ok(line.text.length >= 80, `${line.text.length}`);
  assert.match(line.text, /(Velluto:|parola)…$/);
});

test("an error says why in words and whether a retry makes sense", () => {
  const retry = only(error("timeout", true));
  assert.equal(
    retry.text,
    "La ricerca si è fermata (tempo scaduto) — si può riprovare",
  );
  assert.ok(phrases.error.timeout.includes(retry.phrase!));
  const final = only(error("unknown", false));
  assert.equal(final.text, "La ricerca si è fermata (errore sconosciuto)");
  assert.ok(phrases.error.unknown.includes(final.phrase!));
});

test("done counts dance events and picks the matching bucket", () => {
  const cases = [
    [nights(6), "Trovate 6 serate", phrases.done.many],
    [[...nights(3), samplePlace()], "Trovate 3 serate", phrases.done.few],
    [[...nights(1), samplePlace()], "Trovata 1 serata", phrases.done.one],
    [[], "Nessuna serata", phrases.done.none],
    [[samplePlace()], "Nessuna serata", phrases.done.extrasOnly],
    // A place that is a dance place counts as a night.
    [[samplePlace({ kind: "dance" })], "Trovata 1 serata", phrases.done.one],
  ] as const;
  for (const [events, text, group] of cases) {
    const line = only(done(), [...events]);
    assert.equal(line.text, text);
    assert.ok(group.includes(line.phrase!), `${text}: ${line.phrase}`);
  }
});

test("every discard reason and error code has its phrases, and nothing else", () => {
  assert.deepEqual(
    Object.keys(phrases.discard).sort(),
    [...DISCARD_REASONS].sort(),
  );
  for (const reason of DISCARD_REASONS)
    assert.ok(phrases.discard[reason].length > 0, reason);
  assert.deepEqual(
    Object.keys(phrases.error).sort(),
    [...RUN_ERROR_CODES].sort(),
  );
  assert.deepEqual(phrases.error, {
    timeout: [
      "Il telefono squilla a vuoto, qui non risponde nessuno.",
      "Qui nessuno risponde, ripassa tra poco.",
    ],
    rate_limited: [
      "Troppa gente al telefono, aspetto il mio turno.",
      "Mi hanno detto di richiamare, aspetto un attimo.",
    ],
    overloaded: [
      "La linea è intasata, ripassa tra poco.",
      "Stasera sono tutti in fila, riprova tra un po'.",
    ],
    unknown: [
      "Niente, oggi non gira. Mi fermo qui.",
      "Mi è caduta la linea, non so perché.",
    ],
  });
});

/** A long made-up run: more of everything than there are phrases. */
function longLog(): LoggedProgress[] {
  const log: LoggedProgress[] = [stage("researcher", 0)];
  for (let i = 0; i < 10; i++) log.push(search(`query ${i}`, 10 + i));
  for (let i = 0; i < 100; i++)
    log.push(fetch(`https://www.s${i}.example/`, 100 + i));
  for (let i = 0; i < 8; i++)
    log.push(toolError(`https://e${i}.example/`, 300 + i));
  log.push(stage("reviewer", 400));
  for (const reason of DISCARD_REASONS)
    for (let i = 0; i < 3; i++)
      log.push(discard(`Scartata Serata ${i}: motivo.`, reason, 500 + i));
  log.push(stage("formatter", 600), error("overloaded", true, 700), done(800));
  return log;
}

test("no phrase repeats in a run; a used-up group leaves only the technical line", () => {
  const lines = logLines(longLog(), nights(2), SEED);
  const used = lines.flatMap((line) => (line.phrase ? [line.phrase] : []));
  assert.equal(new Set(used).size, used.length);
  // Each discard reason has one phrase: the second and third discard get none.
  const discards = lines.filter((line) => line.text.startsWith("Serata"));
  assert.equal(discards.length, DISCARD_REASONS.length * 3);
  for (let r = 0; r < DISCARD_REASONS.length; r++) {
    const [first, second, third] = discards.slice(r * 3, r * 3 + 3);
    assert.ok(first!.phrase);
    assert.equal(second!.phrase, undefined);
    assert.equal(third!.phrase, undefined);
  }
  // 6 trouble phrases for 8 tool errors.
  const errors = lines.filter((line) => line.text.startsWith("Non riesco"));
  assert.equal(
    errors.filter((line) => line.phrase).length,
    phrases.trouble.length,
  );
});

test("same log, same lines; a partial log gives the first lines of the full one", () => {
  const logs = [longLog(), sampleLog as LoggedProgress[]];
  for (const log of logs) {
    const full = logLines(log, nights(3), SEED);
    assert.deepEqual(logLines(log, nights(3), SEED), full);
    for (const cut of [1, 2, 5, 9, 13, log.length - 1]) {
      const partial = logLines(log.slice(0, cut), nights(3), SEED);
      assert.deepEqual(partial, full.slice(0, partial.length), `cut ${cut}`);
    }
  }
});

test("the sample log runs through and gives fewer lines than entries", () => {
  const log = sampleLog as LoggedProgress[];
  const lines = logLines(log, nights(5), SEED);
  assert.ok(lines.length > 0 && lines.length < log.length);
  for (const line of lines) assert.doesNotMatch(line.text, /https?:|www\./);
});

test("phrases: no exclamation marks, no emoji, no real venue or site names", () => {
  const all = [
    ...phrases.start,
    ...phrases.search,
    ...phrases.trouble,
    ...phrases.review,
    ...phrases.format,
    ...phrases.idle,
    ...Object.values(phrases.discard).flat(),
    ...Object.values(phrases.error).flat(),
    ...Object.values(phrases.done).flat(),
  ];
  const root = new URL("../../../", import.meta.url);
  const real = new Set<string>();
  for (const file of ["src/agents/places.ts", "src/agents/weekly-nights.ts"]) {
    const source = readFileSync(new URL(file, root), "utf8");
    for (const [, name] of source.matchAll(
      /(?:name|venue|organizer): "([^"]+)"/g,
    ))
      real.add(name!.toLowerCase());
    for (const [, host] of source.matchAll(/https:\/\/(?:www\.)?([^/"]+)/g))
      real.add(host!.toLowerCase());
  }
  // Names and sites of the seed list too (table cells, and the part before a comma).
  const seedList = readFileSync(
    new URL("src/agents/prompts/known-sources.md", root),
    "utf8",
  );
  for (const line of seedList.split("\n"))
    for (const cell of line.split("|"))
      for (const text of [cell, cell.split(",")[0]!, cell.split("(")[0]!]) {
        const name = text.trim().toLowerCase();
        if (name.length >= 5) real.add(name);
      }
  for (const phrase of all) {
    assert.doesNotMatch(phrase, /!/, phrase);
    assert.doesNotMatch(phrase, /\p{Extended_Pictographic}/u, phrase);
    for (const name of real)
      assert.ok(!phrase.toLowerCase().includes(name), `${phrase}: ${name}`);
  }
});

test("another run gets another phrase order, the same run always the same", () => {
  const firstStart = (seed: string) =>
    logLines([stage("researcher")], [], seed)[0]!.phrase;
  const seeds = ["a", "b", "c", "d", "e", "f", "g", "h"];
  assert.ok(new Set(seeds.map(firstStart)).size > 1);
  assert.equal(firstStart("a"), firstStart("a"));
});
