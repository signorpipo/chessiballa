// The data both pages share: fetching and checking the /api/run answer. Each page draws it
// its own way, so nothing in this folder is about how it looks.
import { FALLBACK_REASONS, type RunResponse } from "../../shared/run.js";

const SOURCES = ["live", "cache", "previous", "sample"];

/** Fetches /api/run and checks its shape. Throws on a network error or a bad answer. */
export async function fetchRun(
  fetchFn: typeof fetch = fetch,
): Promise<RunResponse> {
  const response = await fetchFn("/api/run");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return parseRunResponse(await response.json());
}

/** Asks the server to start a real run, with the owner's confirmation. */
export async function startRun(
  fetchFn: typeof fetch = fetch,
): Promise<RunResponse> {
  const response = await fetchFn("/api/run", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ confirm: true }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return parseRunResponse(await response.json());
}

type Ready = Extract<RunResponse, { status: "ready" }>;

/**
 * What a click ends with: a run to show, the owner said no to a real run, or the run
 * did not end in a saved result (it failed, or took longer than a run can).
 */
export type RunOutcome = Ready | { status: "declined" } | { status: "failed" };

/** How often the page asks again while a run is going on. */
export const POLL_MS = 3_000;
/** A run stops within 5 minutes; past this the page stops waiting. */
export const MAX_WAIT_MS = 6 * 60_000;

export type LoadRunOptions = {
  /** Asks the owner before a real run (temporary, until the public release). */
  confirm: () => boolean;
  /** Called with each answer while a run is going on, e.g. to show its log. */
  onRunning?: (response: Extract<RunResponse, { status: "running" }>) => void;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
};

/**
 * The whole click: the saved run if there is one; otherwise, after the confirmation, a
 * real run, waiting for it by asking again every few seconds. Throws on a network error
 * or a bad answer.
 */
export async function loadRun(options: LoadRunOptions): Promise<RunOutcome> {
  const fetchFn = options.fetchFn ?? fetch;
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  let response = await fetchRun(fetchFn);
  if (response.status === "needsConfirmation") {
    if (!options.confirm()) return { status: "declined" };
    response = await startRun(fetchFn);
  }
  for (
    let waited = 0;
    response.status === "running" && waited < MAX_WAIT_MS;
    waited += POLL_MS
  ) {
    options.onRunning?.(response);
    await sleep(POLL_MS);
    response = await fetchRun(fetchFn);
  }
  // Still running, or nothing saved once the run ended: it did not work out.
  return response.status === "ready" ? response : { status: "failed" };
}

/**
 * Server data is untrusted: the fields the pages rely on are checked before use, and any
 * other shape throws. The events themselves are not checked field by field: React shows
 * their values as text, and links go through `isSafeLink`.
 */
export function parseRunResponse(json: unknown): RunResponse {
  if (!isObject(json)) throw new Error("Unexpected response shape");
  if (json.status === "needsConfirmation") return { status: json.status };

  if (json.status === "running") {
    if (typeof json.startedAt !== "string" || !Array.isArray(json.log))
      throw new Error("Unexpected response shape");
    return json as RunResponse;
  }

  const run = json.run;
  const ok =
    json.status === "ready" &&
    SOURCES.includes(json.source as string) &&
    (json.fallbackReason === undefined ||
      (FALLBACK_REASONS as readonly unknown[]).includes(json.fallbackReason)) &&
    isObject(run) &&
    Array.isArray(run.events) &&
    Array.isArray(run.log) &&
    typeof run.version === "number" &&
    typeof run.startedAt === "string" &&
    typeof run.from === "string" &&
    typeof run.to === "string" &&
    typeof run.seconds === "number" &&
    typeof run.costUsd === "number";
  if (!ok) throw new Error("Unexpected response shape");
  return json as RunResponse;
}

/** Only well-formed https links are shown, on either page. */
export function isSafeLink(value: string | null): value is string {
  if (!value) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
