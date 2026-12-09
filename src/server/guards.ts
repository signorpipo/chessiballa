// Cost guards, checked before every real (paid) run. All come from env, so the owner can
// change them on Vercel without a deploy. A missing or broken value stops real runs
// instead of running without a limit.

import { getTimeWindow } from "../agents/time-window.js";
import type { FallbackReason } from "../shared/run.js";

export type GuardConfig = {
  /** Total the real runs may cost, in USD, across every place that runs them. */
  budgetUsd: number;
  /** Last day real runs may happen, "YYYY-MM-DD", Rome time. */
  expiresOn: string;
  /** Tokens one run may use; the pipeline stops before the next agent call past it. */
  runTokenCap: number;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Reads the guards from env; null when any is missing or not valid. */
export function readGuardConfig(
  env: Record<string, string | undefined>,
): GuardConfig | null {
  const budgetUsd = Number(env.TOTAL_BUDGET_USD);
  const runTokenCap = Number(env.RUN_TOKEN_CAP);
  const expiresOn = env.EXPIRES_ON?.trim() ?? "";
  const valid =
    env.TOTAL_BUDGET_USD?.trim() &&
    env.RUN_TOKEN_CAP?.trim() &&
    Number.isFinite(budgetUsd) &&
    budgetUsd >= 0 &&
    Number.isInteger(runTokenCap) &&
    runTokenCap > 0 &&
    DATE.test(expiresOn);
  return valid ? { budgetUsd, expiresOn, runTokenCap } : null;
}

/**
 * Why a real run may not start, or null when it may. A config that could not be read
 * counts as an error: better the fallback than a run with no limit.
 */
export function guardProblem(
  config: GuardConfig | null,
  spentUsd: number,
  now: Date,
): FallbackReason | null {
  if (!config) return "error";
  if (getTimeWindow(now).startDate > config.expiresOn) return "expired";
  if (spentUsd >= config.budgetUsd) return "budget";
  return null;
}
