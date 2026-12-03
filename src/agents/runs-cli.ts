// Looks at saved runs without calling the API: `npm run runs`.
//   (no arguments)              one line per run: events, cost, time, searches, models
//   -- runs/<file>.json         report of that run against the previous run with events
//   -- latest                   same, for the newest run
//   -- <file> --against <file>  report against a chosen run

import { readFileSync, readdirSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  RUNS_DIR,
  diffEvents,
  formatList,
  formatReport,
  pickBaseline,
  summarize,
  type SavedRun,
} from "./run-report.js";

const { values, positionals } = parseArgs({
  options: { against: { type: "string" } },
  allowPositionals: true,
});

const files = (() => {
  try {
    return readdirSync(RUNS_DIR)
      .filter((name) => name.endsWith(".json"))
      .sort()
      .map((name) => `${RUNS_DIR}/${name}`);
  } catch {
    return [];
  }
})();

/** The saved run, or null if the file is missing or not valid JSON. */
function load(file: string): SavedRun | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as SavedRun;
  } catch {
    return null;
  }
}

function loadOrQuit(file: string): SavedRun {
  const run = load(file);
  if (run) return run;
  console.error(`Cannot read ${file}: missing or not valid JSON.`);
  process.exit(1);
}

const target = positionals[0] === "latest" ? files.at(-1) : positionals[0];

if (target === undefined) {
  if (!files.length) console.log(`No saved runs in ${RUNS_DIR}/.`);
  for (const file of files) {
    const run = load(file);
    console.log(
      run
        ? formatList([summarize(file, run)])
        : `${file} | UNREADABLE (not valid JSON)`,
    );
  }
} else {
  const run = loadOrQuit(target);
  const againstFile =
    values.against ??
    pickBaseline(files, target, (file) => load(file)?.events !== undefined);
  let against;
  if (againstFile) {
    const other = loadOrQuit(againstFile);
    against = {
      summary: summarize(againstFile, other),
      diff:
        run.events && other.events
          ? diffEvents(other.events, run.events)
          : null,
    };
  }
  console.log(formatReport(summarize(target, run), against));
}
