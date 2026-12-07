// The progress events live in src/shared/progress.ts (the page reads them too); the
// agents code imports them from here.

export type {
  AgentRole,
  LoggedProgress,
  ProgressEvent,
} from "../shared/progress.js";
import type { LoggedProgress, ProgressEvent } from "../shared/progress.js";

export type ProgressListener = (event: ProgressEvent) => void;

/**
 * Records progress events with their timing, so the CLI and the server save runs the same
 * way. `record` returns the timed event, for printing or streaming it.
 */
export function progressRecorder(startedAt: number, clock = Date.now) {
  const log: LoggedProgress[] = [];
  const record = (event: ProgressEvent): LoggedProgress => {
    const timed = { ...event, ms: clock() - startedAt };
    log.push(timed);
    return timed;
  };
  return { log, record };
}
