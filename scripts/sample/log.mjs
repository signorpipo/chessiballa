// Fake progress log for the invented run, in the ProgressEvent shape of src/agents/progress.ts,
// lasting about 4.5 s (test speed). Discards carry a `reason` code so the page can pick the line
// from phrases.json; `reason` is not in ProgressEvent yet (decide during integration).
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
  ["discard", { text: "Bingo in Tacchi", reason: "showOnly" }],
  ["discard", { text: "Notte Bianca Bergamo", reason: "outOfArea" }],
  ["discard", { text: "LACCA (doppione)", reason: "duplicate" }],
  ["discard", { text: "Techno Club Lambrate", reason: "notGay" }],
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
