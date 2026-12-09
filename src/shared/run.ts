// What the server sends the page for one run, and what the shared weekly cache in Blob
// stores. The sample run and the "previous cycle" fallback have the same shape, so the page
// never needs to know where a run came from, only its `source`. It holds only what could be
// public: raw pages and transcripts stay in local runs/ files.

import type { DanceEvent } from "./event.js";
import type { LoggedProgress } from "./progress.js";

/**
 * Bump by hand when prompts or the shape of the data change: a saved run with another
 * version is never used (it is part of the cache key).
 */
export const PIPELINE_VERSION = 1;

/** One finished run. */
export type RunResult = {
  /** The `PIPELINE_VERSION` that produced it. */
  version: number;
  /**
   * The click that started the run, Rome local time: "2026-12-05T19:32". Not the start of
   * the weekly cycle: the cache key carries that.
   */
  startedAt: string;
  /** First and last day searched, "YYYY-MM-DD". The page shows each visitor their own window. */
  from: string;
  to: string;
  events: DanceEvent[];
  /** The agents' actions with timings; the page replays it, sped up. */
  log: LoggedProgress[];
  /** How long the real run took. */
  seconds: number;
  costUsd: number;
};

/**
 * Where a run comes from, so the page can label it:
 * - `live`: this visitor's click paid for it, shown at real pace;
 * - `cache`: this cycle's saved run, replayed;
 * - `previous`: last cycle's run, shown as past because this one could not happen;
 * - `sample`: the invented example run committed in the repo.
 */
export type RunSource = "live" | "cache" | "previous" | "sample";

/** Why a fallback is shown instead of a real run: budget spent, key expired, or a failure. */
export const FALLBACK_REASONS = ["budget", "expired", "error"] as const;
export type FallbackReason = (typeof FALLBACK_REASONS)[number];

/**
 * Answer to the page: a run, a marker saying a run is going on (the page asks again in a
 * few seconds), or "needs confirmation": nothing is saved for this cycle and a real run
 * could start, but only when the page calls again with the confirmation (temporary, until
 * the public release; see docs/decisions.md 2026-12-09).
 */
export type RunResponse =
  | { status: "needsConfirmation" }
  | { status: "ready"; source: "live" | "cache"; run: RunResult }
  | {
      status: "ready";
      source: "previous" | "sample";
      run: RunResult;
      fallbackReason?: FallbackReason;
    }
  | { status: "running"; startedAt: string; log: LoggedProgress[] };
