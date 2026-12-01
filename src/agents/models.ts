// Models the agents can use, with list prices in USD per million tokens
// (https://platform.claude.com/docs/en/about-claude/pricing, checked on 2026-12-01).

import type { AgentRole } from "./progress.js";
import type { Usage } from "./run-agent.js";

type Price = {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
};

const HAIKU_LONG_PROMPT = 100_000;
const HAIKU_LONG: Price = {
  input: 0.5,
  output: 2.5,
  cacheWrite: 0.625,
  cacheRead: 0.05,
};

const PRICES = {
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  "claude-sonnet-5-5": {
    input: 2,
    output: 10,
    cacheWrite: 2.5,
    cacheRead: 0.1,
  },
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    cacheWrite: 0.125,
    cacheRead: 0.01,
  },
} satisfies Record<string, Price>;
const PRICE_PER_SEARCH = 0.01;

export type ModelId = keyof typeof PRICES;

export function isModelId(value: string): value is ModelId {
  return Object.hasOwn(PRICES, value);
}

/** How much the agents think; it decides much of the output, so of the time and cost. */
export type Effort = "low" | "medium" | "high";

/** On `low` the Reviewer contradicted itself in a real run; `medium` costs little more. */
export const DEFAULT_EFFORTS: Record<AgentRole, Effort> = {
  researcher: "medium",
  reviewer: "medium",
  formatter: "low",
};

export function isEffort(value: string): value is Effort {
  return ["low", "medium", "high"].includes(value);
}

/**
 * In the real run of 2026-12-01 Haiku found every dance night Opus had found, plus one,
 * for at most $0.19 instead of $1.46.
 */
export const DEFAULT_MODELS: Record<AgentRole, ModelId> = {
  researcher: "claude-haiku-5-5",
  reviewer: "claude-haiku-5-5",
  formatter: "claude-haiku-5-5",
};

/** Cost of one API response. */
export function costUsd(model: ModelId, usage: Omit<Usage, "costUsd">): number {
  const prompt =
    usage.inputTokens + usage.cacheWriteTokens + usage.cacheReadTokens;
  // The sum over a tool loop can pass the limit even if no single prompt does, so this
  // may overestimate.
  const price =
    model === "claude-haiku-5-5" && prompt > HAIKU_LONG_PROMPT
      ? HAIKU_LONG
      : PRICES[model];
  return (
    (usage.inputTokens * price.input +
      usage.outputTokens * price.output +
      usage.cacheWriteTokens * price.cacheWrite +
      usage.cacheReadTokens * price.cacheRead) /
      1_000_000 +
    usage.webSearches * PRICE_PER_SEARCH
  );
}
