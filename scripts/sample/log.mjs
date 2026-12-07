// Fake progress log for the invented run, in the ProgressEvent shape of src/agents/progress.ts,
// lasting about 4.5 s (test speed). Discards carry the full sentence in `text`, plus `name` and
// a `reason` code (DISCARD_REASONS in src/shared/progress.ts) so the page can pick its line.
// Usage: node log.mjs <out.json>
import fs from "node:fs";

const SITE = "https://example.org/chessiballa-fixture/site";
const steps = [
  ["stage", { role: "researcher" }],
  ["fetch", { url: `${SITE}/la-fossa` }],
  ["fetch_done", { url: `${SITE}/la-fossa`, title: "La Fossa" }],
  ["fetch", { url: `${SITE}/officina-nove` }],
  ["fetch_done", { url: `${SITE}/officina-nove`, title: "Officina Nove" }],
  ["search", { query: "serata gay sabato Milano" }],
  ["search_done", { query: "serata gay sabato Milano", results: 11 }],
  ["fetch", { url: `${SITE}/ferro-club` }],
  [
    "tool_error",
    {
      tool: "web_fetch",
      target: `${SITE}/bar-sottovoce`,
      errorCode: "unavailable",
    },
  ],
  ["search", { query: "capodanno queer Milano" }],
  ["search_done", { query: "capodanno queer Milano", results: 0 }],
  ["fetch", { url: `${SITE}/capannone-7` }],
  ["fetch_done", { url: `${SITE}/capannone-7`, title: "Capannone 7" }],
  ["stage", { role: "reviewer" }],
  [
    "discard",
    {
      text: "Scartata Bingo in Tacchi: è solo uno show, non si balla",
      name: "Bingo in Tacchi",
      reason: "showOnly",
    },
  ],
  [
    "discard",
    {
      text: "Scartata Notte Bianca Bergamo: fuori dalla zona di Milano",
      name: "Notte Bianca Bergamo",
      reason: "outOfArea",
    },
  ],
  [
    "discard",
    {
      text: "Scartata LACCA: doppione",
      name: "LACCA",
      reason: "duplicate",
    },
  ],
  [
    "discard",
    {
      text: "Scartata Techno Club Lambrate: niente di gay",
      name: "Techno Club Lambrate",
      reason: "notGay",
    },
  ],
  ["stage", { role: "formatter" }],
  ["done", { events: 96 }],
];
const TOTAL = 4500;
const gap = TOTAL / steps.length;
const log = steps.map(([type, data], i) => ({
  type,
  ...("role" in data || type === "done"
    ? {}
    : { role: i < 13 ? "researcher" : "reviewer" }),
  ...data,
  ms: Math.round(i * gap + (i % 3) * 40),
}));
fs.writeFileSync(process.argv[2], JSON.stringify(log, null, 2));
console.log(log.length, "log lines, last at", log.at(-1).ms, "ms");
