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

/**
 * Server data is untrusted: the fields the pages rely on are checked before use, and any
 * other shape throws. The events themselves are not checked field by field: React shows
 * their values as text, and links go through `isSafeLink`.
 */
export function parseRunResponse(json: unknown): RunResponse {
  if (!isObject(json)) throw new Error("Unexpected response shape");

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
