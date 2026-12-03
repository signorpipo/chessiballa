// Reads the runs saved under runs/ and compares them, so checking a run costs no tokens.
// Used by `npm run runs` (runs-cli.ts) and by the pipeline-run skill.

import type { DanceEvent } from "../shared/event.js";
import { totalTokens } from "./pipeline.js";
import { emptyUsage, type Usage } from "./run-agent.js";

/** Where cli.ts saves each run. */
export const RUNS_DIR = "runs";

/** A saved run as JSON.parse gives it back: older versions saved fewer fields. */
export type SavedRun = {
  now?: string;
  error?: string;
  events?: DanceEvent[];
  transcript?: { step: string; model?: string }[];
  usage?: Partial<Usage>;
  /** Older versions saved the cost here instead of in usage. */
  costUsd?: number;
  seconds?: number;
};

export type RunSummary = {
  file: string;
  failed: boolean;
  costUsd: number | null;
  seconds: number | null;
  tokens: number | null;
  searches: number | null;
  fetches: number | null;
  /** Model of each step, in order. */
  models: { step: string; model: string }[];
  dance: number | null;
  extras: number | null;
  certainty: Record<string, number>;
};

export function summarize(file: string, run: SavedRun): RunSummary {
  const usage = run.usage;
  const events = run.events ?? null;
  const certainty: Record<string, number> = {};
  for (const event of events ?? [])
    certainty[event.certainty] = (certainty[event.certainty] ?? 0) + 1;
  return {
    file,
    failed: run.error !== undefined || events === null,
    costUsd: usage?.costUsd ?? run.costUsd ?? null,
    seconds: run.seconds ?? null,
    tokens: usage ? totalTokens({ ...emptyUsage(), ...usage }) : null,
    searches: usage?.webSearches ?? null,
    fetches: usage?.webFetches ?? null,
    models: (run.transcript ?? []).map(({ step, model }) => ({
      step,
      model: model ?? "?",
    })),
    dance: events && events.filter((event) => event.kind === "dance").length,
    extras: events && events.filter((event) => event.kind !== "dance").length,
    certainty,
  };
}

export type RunDiff = {
  /** Events in the new run only, as "name (day)". */
  added: string[];
  /** Events in the old run only. */
  missing: string[];
  /** Events in both whose certainty changed, e.g. "X (day): recurring → confirmed". */
  changed: string[];
};

const label = (event: DanceEvent) =>
  `${event.name} (${event.isPlace ? "place" : event.startsAt.slice(0, 10)})`;

/**
 * Events are matched by id (a slug of name and date), so a night that moved or was
 * renamed shows up both as new and as gone.
 */
export function diffEvents(older: DanceEvent[], newer: DanceEvent[]): RunDiff {
  const before = new Map(older.map((event) => [event.id, event]));
  const after = new Map(newer.map((event) => [event.id, event]));
  const changed: string[] = [];
  for (const [id, event] of after) {
    const old = before.get(id);
    if (old && old.certainty !== event.certainty)
      changed.push(`${label(event)}: ${old.certainty} → ${event.certainty}`);
  }
  return {
    added: newer.filter(({ id }) => !before.has(id)).map(label),
    missing: older.filter(({ id }) => !after.has(id)).map(label),
    changed,
  };
}

const money = (value: number | null) =>
  value === null ? "?" : `$${value.toFixed(3)}`;
const count = (value: number | null) => (value === null ? "?" : String(value));
const secs = (value: number | null) =>
  `${value === null ? "?" : value.toFixed(0)} s`;
const fileName = (path: string) => path.split(/[\\/]/).at(-1) ?? path;

/**
 * The run to compare with by default: the newest one saved before the target that has
 * events. Files are compared by name (an ISO timestamp), so any path form works.
 */
export function pickBaseline(
  files: string[],
  target: string,
  hasEvents: (file: string) => boolean,
): string | undefined {
  const name = fileName(target);
  return files
    .filter((file) => fileName(file) < name)
    .sort()
    .reverse()
    .find(hasEvents);
}

/**
 * One line per run, oldest first, to see what runs usually cost. A cheap run with no
 * searches is usually a `--redo`, which skips the research.
 */
export function formatList(summaries: RunSummary[]): string {
  return summaries
    .map((run) =>
      [
        run.file,
        run.failed ? "FAILED" : `${count(run.dance)}+${count(run.extras)} ev`,
        money(run.costUsd),
        secs(run.seconds),
        `${count(run.searches)} searches`,
        [...new Set(run.models.map(({ model }) => model))].join(",") || "?",
      ].join(" | "),
    )
    .join("\n");
}

export function formatReport(
  run: RunSummary,
  against?: { summary: RunSummary; diff: RunDiff | null },
): string {
  const lines = [
    `Run ${run.file}${run.failed ? " (FAILED)" : ""}`,
    `  cost ${money(run.costUsd)} | ${secs(run.seconds)} | ` +
      `${count(run.tokens)} tokens | ${count(run.searches)} searches, ` +
      `${count(run.fetches)} fetches`,
    `  events: ${count(run.dance)} dance, ${count(run.extras)} extras | ` +
      Object.entries(run.certainty)
        .map(([name, n]) => `${name} ${n}`)
        .join(", "),
    `  models: ${run.models.map(({ step, model }) => `${step}: ${model}`).join(", ") || "?"}`,
  ];
  if (against) {
    const old = against.summary;
    lines.push(
      `Against ${old.file}: cost ${money(old.costUsd)}, ` +
        `${secs(old.seconds)}, ${count(old.dance)} dance, ` +
        `${count(old.extras)} extras`,
    );
    const diff = against.diff;
    if (!diff) lines.push("  (no events to compare)");
    else {
      lines.push(`  new: ${diff.added.join("; ") || "none"}`);
      lines.push(`  gone: ${diff.missing.join("; ") || "none"}`);
      lines.push(`  certainty changed: ${diff.changed.join("; ") || "none"}`);
    }
  }
  return lines.join("\n");
}
