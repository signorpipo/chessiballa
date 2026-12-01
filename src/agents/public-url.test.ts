import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  isPrivateAddress,
  isPublicUrl,
  leadsToPublicHost,
} from "./public-url.js";
import { fakeNetwork, html, restoreNetwork } from "./test-helpers.js";

afterEach(restoreNetwork);

test("isPublicUrl accepts only https with a public host name", () => {
  assert.ok(isPublicUrl("https://www.a.it/x?y=1"));
  for (const url of [
    "http://a.it",
    "https://127.0.0.1/",
    "https://2130706433/",
    "https://[::1]/",
    "https://localhost/",
    "https://a.it:8443/",
    "https://user@a.it/",
    "https://x.internal/",
    "https://printer.local/",
    "file:///etc/passwd",
    "boh",
  ])
    assert.ok(!isPublicUrl(url), url);
});

test("isPrivateAddress knows private, local and reserved ranges", () => {
  for (const address of [
    "0.0.0.0",
    "10.1.2.3",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.1.1",
    "224.0.0.1",
    "::1",
    "::ffff:10.0.0.1",
    "64:ff9b::a00:1",
    "64:ff9b:1::1",
    "2002:7f00:1::",
    "2001::1",
    "fec0::1",
    "fd00::1",
    "fe80::1",
  ])
    assert.ok(isPrivateAddress(address), address);
  for (const address of [
    "8.8.8.8",
    "172.32.0.1",
    "2a00:1450::1",
    "2001:4860:4860::8888",
  ])
    assert.ok(!isPrivateAddress(address), address);
});

test("leadsToPublicHost checks where the name leads", async () => {
  fakeNetwork(
    () => html(""),
    (host) => (host === "evil.it" ? "169.254.169.254" : "8.8.8.8"),
  );
  assert.equal(await leadsToPublicHost("https://evil.it/"), false);
  assert.equal(await leadsToPublicHost("https://a.it/"), true);
});

test("leadsToPublicHost doesn't wait for a name server that is silent", async () => {
  fakeNetwork(
    () => html(""),
    () => new Promise<string>(() => {}),
  );
  const stop = new AbortController();
  const answer = leadsToPublicHost("https://a.it/", stop.signal);
  stop.abort(new Error("too slow"));
  await assert.rejects(answer, /too slow/);
  // Also when the time was already over.
  await assert.rejects(leadsToPublicHost("https://a.it/", stop.signal), /slow/);
});
