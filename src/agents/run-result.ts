// Turns a finished pipeline run into the public RunResult the page and the cache use.
// Only copies the public fields, so transcripts and raw pages can't leak by accident.

import type { LoggedProgress } from "../shared/progress.js";
import { PIPELINE_VERSION, type RunResult } from "../shared/run.js";
import type { PipelineResult } from "./pipeline.js";

export function toRunResult(
  result: Pick<PipelineResult, "window" | "events" | "usage">,
  log: LoggedProgress[],
  seconds: number,
): RunResult {
  return {
    version: PIPELINE_VERSION,
    startedAt: result.window.nowLocal,
    from: result.window.startDate,
    to: result.window.endDate,
    events: result.events,
    log,
    seconds,
    costUsd: result.usage.costUsd,
  };
}
