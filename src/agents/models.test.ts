import assert from "node:assert/strict";
import { test } from "node:test";
import { costUsd, isModelId } from "./models.js";
import { emptyUsage } from "./run-agent.js";

const usage = (parts: object) => ({ ...emptyUsage(), ...parts });
const isClose = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test("costUsd adds tokens, cache and searches", () => {
  isClose(
    costUsd(
      "claude-sonnet-5-5",
      usage({
        inputTokens: 1_000_000,
        outputTokens: 1_000_000,
        cacheWriteTokens: 1_000_000,
        cacheReadTokens: 1_000_000,
        webSearches: 10,
      }),
    ),
    2 + 10 + 2.5 + 0.1 + 0.1,
  );
});

test("Haiku costs more on long prompts", () => {
  isClose(costUsd("claude-haiku-5-5", usage({ inputTokens: 100_000 })), 0.01);
  isClose(costUsd("claude-haiku-5-5", usage({ inputTokens: 200_000 })), 0.1);
});

test("isModelId knows only the models with a price", () => {
  assert.ok(isModelId("claude-haiku-5-5"));
  for (const name of ["claude-unknown", "toString", ""])
    assert.ok(!isModelId(name), name);
});
