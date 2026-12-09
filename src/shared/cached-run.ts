// What the shared weekly cache stores in Blob, and the rules for what may be saved. Blob
// files have public URLs, so it holds only what could be public (see `RunResult`): raw
// pages and transcripts stay in local runs/ files.

import type { LoggedProgress } from "./progress.js";
import type { RunResult } from "./run.js";

/** One saved run: the public `RunResult` plus what the cache itself needs to know. */
export type CachedRun = {
  /** The weekly cycle it belongs to (the Thursday that opened it, "2026-12-03"). */
  cycleId: string;
  /** When it was saved, ISO 8601 UTC. */
  createdAt: string;
  /** How many pages the run read, to judge whether an empty run is believable. */
  pagesRead: number;
  run: RunResult;
};

/**
 * The marker that says a run is going on. Later clicks wait and watch `log` instead of
 * paying for a second run. Best effort: two functions can both start before either
 * writes it, which is fine at this scale.
 */
export type RunLock = {
  /** When the run started, ISO 8601 UTC. */
  startedAt: string;
  /** The progress so far, for the visitors who are waiting. */
  log: LoggedProgress[];
};

/**
 * Where a saved run lives. The key is only the pipeline version and the cycle: never a
 * commit, deploy, branch or environment, or every push would lose the week's run.
 */
export function runKey(version: number, cycleId: string): string {
  return `runs/${version}/${cycleId}.json`;
}

/** Same rule for the lock, in its own folder. */
export function lockKey(version: number, cycleId: string): string {
  return `locks/${version}/${cycleId}.json`;
}

/**
 * What the real runs have cost so far, from every place that runs them (production,
 * previews, local dev and the CLI): the total budget guard reads it. Read, add, write:
 * two runs ending at the same moment could lose one addition, which is fine at this scale
 * (the Console spend limit stays the real safety net).
 */
export type Spend = {
  totalUsd: number;
  runs: number;
  /** ISO 8601 UTC. */
  updatedAt: string;
};

/** One file for all versions and cycles: the budget is the owner's, not a week's. */
export const SPEND_KEY = "spend.json";

/** Pages read in a run: by our code or by `web_fetch`, both log a `fetch_done`. */
export function pagesReadIn(log: LoggedProgress[]): number {
  return log.filter((entry) => entry.type === "fetch_done").length;
}

/** Functions stop after 300 s: a lock older than this belongs to a run that died. */
export const LOCK_STALE_MS = 5 * 60 * 1000;

export function isLockStale(lock: RunLock, now: Date): boolean {
  return now.getTime() - new Date(lock.startedAt).getTime() > LOCK_STALE_MS;
}

/**
 * A run with no events is saved only if it read at least this many pages: otherwise a
 * run where most fetches failed would block the whole week with "resti a casa".
 * To be tuned after real runs.
 */
export const MIN_PAGES_FOR_EMPTY_RUN = 5;

/**
 * Only completed runs are saved: the log must end with `done` and hold no `error`.
 * A run where the agents found no night counts only if enough pages were read. The
 * nights the agents found are counted, not the cards: our code always adds the fixed
 * places and the usual weekly nights, so a run that found nothing still has cards.
 */
export function isSavable(
  run: RunResult,
  { pagesRead, foundNights }: { pagesRead: number; foundNights: number },
): boolean {
  const failed = run.log.some((entry) => entry.type === "error");
  const done = run.log.at(-1)?.type === "done";
  if (failed || !done) return false;
  return foundNights > 0 || pagesRead >= MIN_PAGES_FOR_EMPTY_RUN;
}
