// One real (paid) run started by the server: runs the pipeline, keeps the lock up to date
// for the visitors who wait, saves the run if it qualifies, adds its cost to the total
// and releases the lock. It runs after the answer is sent (`waitUntil` on Vercel), so it
// never throws: every failure is logged and the next step still happens.

import type { PipelineOptions, PipelineResult } from "../agents/pipeline.js";
import { PipelineError } from "../agents/pipeline.js";
import { progressRecorder } from "../agents/progress.js";
import { toRunResult } from "../agents/run-result.js";
import {
  isSavable,
  pagesReadIn,
  type CachedRun,
} from "../shared/cached-run.js";
import type { ProgressEvent } from "../shared/progress.js";
import { PIPELINE_VERSION } from "../shared/run.js";
import { addSpend, type RunStore } from "./run-store.js";

/** The pipeline as the server calls it; tests pass a fake. */
export type PipelineRunner = (
  options: Pick<PipelineOptions, "onProgress" | "now" | "tokenCap" | "signal">,
) => Promise<
  Pick<PipelineResult, "window" | "events" | "foundNights" | "usage">
>;

/**
 * Functions stop after 300 s, and what follows the run (save, spend, lock) needs a few
 * seconds: past this the call in progress is aborted.
 */
export const RUN_TIME_LIMIT_MS = 270_000;
/** The lock (and the log the waiting visitors see) is rewritten at most this often. */
export const LOCK_WRITE_MS = 5_000;

export type RealRunOptions = {
  store: RunStore;
  runPipeline: PipelineRunner;
  clock: () => Date;
  cycleId: string;
  /** When the lock was written, ISO 8601 UTC: rewrites keep it. */
  lockStartedAt: string;
  tokenCap: number;
  signal?: AbortSignal;
};

export async function realRun(options: RealRunOptions): Promise<void> {
  const { store, clock, cycleId, lockStartedAt } = options;
  const startMs = clock().getTime();
  const { log, record } = progressRecorder(startMs, () => clock().getTime());

  // Lock writes go one after the other, so an older log never overwrites a newer one.
  let lockWrites = Promise.resolve();
  let lastLockWrite = startMs;
  const writeLock = () => {
    const snapshot = [...log];
    lockWrites = lockWrites
      .then(() =>
        store.putLock(PIPELINE_VERSION, cycleId, {
          startedAt: lockStartedAt,
          log: snapshot,
        }),
      )
      .catch((error: unknown) => console.error("lock update failed", error));
  };
  const onProgress = (event: ProgressEvent) => {
    record(event);
    const nowMs = clock().getTime();
    if (nowMs - lastLockWrite >= LOCK_WRITE_MS) {
      lastLockWrite = nowMs;
      writeLock();
    }
  };

  let costUsd = 0;
  try {
    const result = await options.runPipeline({
      onProgress,
      now: new Date(startMs),
      tokenCap: options.tokenCap,
      signal: options.signal,
    });
    costUsd = result.usage.costUsd;
    const seconds = (clock().getTime() - startMs) / 1000;
    const run = toRunResult(result, log, seconds);
    const pagesRead = pagesReadIn(log);
    if (isSavable(run, { pagesRead, foundNights: result.foundNights })) {
      const cached: CachedRun = {
        cycleId,
        createdAt: clock().toISOString(),
        pagesRead,
        run,
      };
      await lockWrites;
      await store.putRun(cached);
    } else {
      console.error("run not saved: no night found and too few pages read");
    }
  } catch (error) {
    // The pipeline already logged a public error line; the message stays in server logs.
    if (error instanceof PipelineError) costUsd = error.usage.costUsd;
    console.error("real run failed", error);
  }

  await lockWrites;
  try {
    await addSpend(store, costUsd, clock());
  } catch (error) {
    console.error(`spend not recorded ($${costUsd.toFixed(2)})`, error);
  }
  try {
    await store.clearLock(PIPELINE_VERSION, cycleId);
  } catch (error) {
    // A lock left behind turns stale after LOCK_STALE_MS and is then ignored.
    console.error("lock not cleared", error);
  }
}
