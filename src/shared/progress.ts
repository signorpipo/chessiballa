// Progress events the pipeline emits while it works. The CLI prints them; the server
// streams them to the page for the live log and records them, with timings, for replay.
// They live in shared/ because the page reads them too.

export type AgentRole = "researcher" | "reviewer" | "formatter";

/** Why a night was set aside, when the code knows it; the page picks its line from it. */
export const DISCARD_REASONS = [
  "outOfArea",
  "showOnly",
  "duplicate",
  "notGay",
  "outsideWindow",
  "usualNight",
] as const;
export type DiscardReason = (typeof DISCARD_REASONS)[number];

/** Why a run stopped. Only the code goes in the log, never the message: the log is public. */
export const RUN_ERROR_CODES = [
  "timeout",
  "rate_limited",
  "overloaded",
  "unknown",
] as const;
export type RunErrorCode = (typeof RUN_ERROR_CODES)[number];

export type ProgressEvent =
  | { type: "stage"; role: AgentRole }
  | { type: "search"; role: AgentRole; query: string }
  | { type: "search_done"; role: AgentRole; query: string; results: number }
  | { type: "fetch"; role: AgentRole; url: string }
  | { type: "fetch_done"; role: AgentRole; url: string; title: string | null }
  | {
      type: "tool_error";
      role: AgentRole;
      tool: string;
      target: string;
      errorCode: string;
    }
  /** A server tool other than web_search and web_fetch. */
  | { type: "other_tool"; role: AgentRole; name: string }
  /**
   * Something set aside, in Italian, e.g. "Scartata La Boum: chiusa". `name` and `reason`
   * only when the code knows why (the models' discards are free text).
   */
  | {
      type: "discard";
      role: AgentRole;
      text: string;
      name?: string;
      reason?: DiscardReason;
    }
  /** The run failed; sent once, just before it stops. */
  | { type: "error"; code: RunErrorCode; retryable: boolean }
  | { type: "done"; events: number };

/** A progress event with the milliseconds since the run started. */
export type LoggedProgress = ProgressEvent & { ms: number };
