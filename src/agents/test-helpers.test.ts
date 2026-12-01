import assert from "node:assert/strict";
import { lookup } from "node:dns/promises";
import { test } from "node:test";
import { fakeNetwork, html, restoreNetwork } from "./test-helpers.js";

test("tests can't reach the real network, also after a fake one", async () => {
  fakeNetwork(() => html("ciao"));
  assert.equal(await (await fetch("https://a.it/")).text(), "ciao");
  restoreNetwork();
  await assert.rejects(fetch("https://a.it/"), /blocked/);
  await assert.rejects(lookup("a.it"), /blocked/);
});
