import assert from "node:assert/strict";
import { test } from "node:test";
import { guardProblem, readGuardConfig, type GuardConfig } from "./guards.js";

const ENV = {
  TOTAL_BUDGET_USD: "3",
  EXPIRES_ON: "2026-12-31",
  RUN_TOKEN_CAP: "800000",
};
const CONFIG: GuardConfig = {
  budgetUsd: 3,
  expiresOn: "2026-12-31",
  runTokenCap: 800_000,
};
// Friday 2026-12-11, 21:00 in Rome.
const NOW = new Date("2026-12-11T20:00:00Z");

test("reads the guards from env", () => {
  assert.deepEqual(readGuardConfig(ENV), CONFIG);
});

test("a missing or broken value gives no config", () => {
  const broken = [
    {},
    { ...ENV, TOTAL_BUDGET_USD: "" },
    { ...ENV, TOTAL_BUDGET_USD: "tre" },
    { ...ENV, TOTAL_BUDGET_USD: "-1" },
    { ...ENV, EXPIRES_ON: undefined },
    { ...ENV, EXPIRES_ON: "31/12/2026" },
    { ...ENV, RUN_TOKEN_CAP: "" },
    { ...ENV, RUN_TOKEN_CAP: "0" },
    { ...ENV, RUN_TOKEN_CAP: "1.5" },
  ];
  for (const env of broken)
    assert.equal(readGuardConfig(env), null, JSON.stringify(env));
});

test("no config: no real run", () => {
  assert.equal(guardProblem(null, 0, NOW), "error");
});

test("a run may start within budget and before the expiry date", () => {
  assert.equal(guardProblem(CONFIG, 2.9, NOW), null);
});

test("the budget is spent once the total reaches it", () => {
  assert.equal(guardProblem(CONFIG, 3, NOW), "budget");
  assert.equal(guardProblem(CONFIG, 3.4, NOW), "budget");
});

test("the expiry day itself still runs, in Rome time", () => {
  const config = { ...CONFIG, expiresOn: "2026-12-11" };
  assert.equal(guardProblem(config, 0, NOW), null);
  // 23:30 UTC on the 11th is already the 12th in Rome.
  const romeNextDay = new Date("2026-12-11T23:30:00Z");
  assert.equal(guardProblem(config, 0, romeNextDay), "expired");
});
