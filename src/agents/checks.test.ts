import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { DanceEvent } from "../shared/event.js";
import {
  checkFindings,
  dropBrokenLinks,
  findProof,
  ownImage,
  ownLinks,
  requireProof,
  urlsIn,
  windowProblem,
} from "./checks.js";
import {
  fakeNetwork,
  finding,
  page,
  restoreNetwork,
  TUESDAY_WINDOW,
} from "./test-helpers.js";

afterEach(restoreNetwork);

// --- Time window ---

test("windowProblem explains in Italian why an event is out", () => {
  const problem = (date: string, start = "23:00", beforeReview = false) =>
    windowProblem(
      finding({ name: "X", date, start }),
      TUESDAY_WINDOW,
      beforeReview,
    );
  assert.equal(problem("2026-12-05"), null);
  assert.match(problem("2026-11-28")!, /Scartata X: fuori dal periodo/);
  // A date that can't be read is left to the Reviewer.
  assert.equal(problem("boh"), null);
  // Monday 00:30 may be Sunday's night: the Reviewer decides, then the code drops it.
  assert.equal(problem("2026-12-07", "00:30", true), null);
  assert.ok(problem("2026-12-07", "00:30"));
  assert.ok(problem("2026-12-07", "20:00", true));
});

test("places are never out of the window", () => {
  const place = finding({ name: "X", place: "yes", date: "2020-01-01" });
  assert.equal(windowProblem(place, TUESDAY_WINDOW, false), null);
});

// --- Proof of the date ---

const angels = finding({
  name: "Toilet Angels",
  date: "2026-12-04",
  start: "23:30",
});

for (const text of [
  "04/12 TOILET ANGELS",
  "Toilet Angels venerdì 4 dicembre 2026",
  "Angels 4-12-2026",
  "4.12 angels",
  "VE4 ANGELS",
  "ven. 4 angels",
  "Dec 4 Angels",
  "Angels dec. 04.2026",
  "Fri, 4 Angels",
  "Friday 4th December Angels",
  "4 e 5 dicembre Angels",
  "startDate 2026-12-04T23:00 angels",
])
  test(`findProof accepts "${text}"`, () => {
    assert.ok(findProof(angels, [page(text)]));
  });

for (const text of [
  "14/12 ANGELS",
  "04/11 Angels",
  "04/12/2025 Angels",
  "Angels 24 dicembre",
  "Angels 4 novembre",
  // When a Telegram post was written, not when the night is.
  "Angels [2026-12-04T10:00Z]",
  "alle 4 Angels",
  "Angels Via Venini 4",
  "04/12 other night",
])
  test(`findProof refuses "${text}"`, () => {
    assert.equal(findProof(angels, [page(text)]), null);
  });

test("findProof wants the name near the date", () => {
  const far = page(`Angels ${"x ".repeat(400)} 04/12`);
  assert.equal(findProof(angels, [far]), null);
});

test("findProof matches a name written in two words", () => {
  const night = finding({ name: "RebelNight", date: "2026-12-05" });
  assert.ok(findProof(night, [page("REBEL NIGHT 5 dicembre")]));
});

test("findProof takes the next day for a night after midnight", () => {
  const night = finding({
    name: "RebelNight",
    date: "2026-12-05",
    start: "00:00",
  });
  assert.ok(findProof(night, [page("RebelNight 6 dicembre")]));
});

test("findProof prefers a page that was opened", () => {
  const proof = findProof(angels, [
    page("04/12 Toilet Angels", { url: "https://search.it/", opened: false }),
    page("04/12 Toilet Angels", { url: "https://read.it/" }),
  ]);
  assert.equal(proof?.url, "https://read.it/");
});

test("requireProof downgrades only a confirmed event without proof", () => {
  const confirmed = { certainty: "confirmed", reason: "Annunciata" };
  const withProof = { ...angels, verdict: confirmed };
  assert.equal(
    requireProof(withProof, [page("04/12 Toilet Angels")]),
    withProof,
  );
  assert.equal(requireProof(withProof, []).verdict?.certainty, "unverified");
  const usual = finding(
    { name: "Angels", date: "2026-12-04", evidence: "usual" },
    1,
    confirmed,
  );
  assert.equal(requireProof(usual, []).verdict?.certainty, "recurring");
  const recurring = {
    ...angels,
    verdict: { certainty: "recurring", reason: "x" },
  };
  assert.equal(requireProof(recurring, []), recurring);
});

// --- Notes for the Reviewer ---

const notesOf = (
  item: typeof angels,
  pages = [] as ReturnType<typeof page>[],
) => checkFindings([item], pages, TUESDAY_WINDOW).get(item.id) ?? [];

test("checkFindings flags pages claimed as checked but not opened", () => {
  const claim = finding({ name: "X", checked: "https://www.a.it/x/" });
  const note = /not opened: https:\/\/www\.a\.it\/x/;
  const url = "https://a.it/x";
  assert.match(notesOf(claim).join(), note);
  assert.match(notesOf(claim, [page("", { url, opened: false })]).join(), note);
  assert.doesNotMatch(notesOf(claim, [page("", { url })]).join(), note);
  // Our code read it, the agent didn't.
  const eventPage = { title: "X", image: null };
  assert.match(notesOf(claim, [page("", { url, eventPage })]).join(), note);
  // Our code read it from a listing and gave it to the Researcher.
  const shown = page("", { url, eventPage, shownToResearcher: true });
  assert.doesNotMatch(notesOf(claim, [shown]).join(), note);
});

test("checkFindings flags duplicates, and dates that can't be read", () => {
  const a = finding({ name: "A", venue: "Contatto", date: "2026-12-05" }, 1);
  const b = finding(
    { name: "B", venue: "Contatto Club", date: "2026-12-05" },
    2,
  );
  const c = finding({ name: "C", venue: "Contatto", date: "boh" }, 3);
  const notes = checkFindings([a, b, c], [], TUESDAY_WINDOW);
  assert.match(notes.get(1)!.join(), /same venue and evening as \[2\]/);
  assert.match(notes.get(3)!.join(), /date is missing or not valid/);
});

// --- The event's own page ---

const padre = finding({
  name: "IL PADRE XXL - XXKINK",
  sources: "https://club.it/eventi/padre",
});
const own = (more: Parameters<typeof page>[1] = {}) =>
  page("serata techno, pubblico LGBTQ+", {
    url: "https://www.club.it/eventi/padre",
    eventPage: { title: "Il Padre XXL", image: "https://club.it/p.jpg" },
    ...more,
  });

test("the event's own page gives the image and the audience", () => {
  assert.equal(ownImage(padre, [own()]), "https://club.it/p.jpg");
  assert.match(notesOf(padre, [own()]).join(), /its own page says: ".*lgbtq/);
});

test("pages about something else give no image", () => {
  const image = "https://club.it/p.jpg";
  for (const other of [
    // A known page or one opened by an agent.
    own({ eventPage: undefined }),
    own({ eventPage: { title: "Altra serata", image } }),
    own({ eventPage: { title: null, image } }),
    // Not named in the event's block.
    own({ url: "https://club.it/eventi/altro" }),
  ])
    assert.equal(ownImage(padre, [other]), null);
  const home = finding({ name: "Il Padre XXL", sources: "https://club.it/" });
  assert.equal(ownImage(home, [own({ url: "https://club.it/" })]), null);
});

// --- Links ---

test("urlsIn takes https links without the punctuation around them", () => {
  assert.deepEqual(
    urlsIn("vedi https://a.it/x, (https://b.it/y). http://c.it"),
    ["https://a.it/x", "https://b.it/y"],
  );
});

const event = (links: Partial<DanceEvent>) =>
  ({
    sourceUrl: "https://a.it/ok",
    ticketUrl: null,
    signupUrl: null,
    imageUrl: null,
    ...links,
  }) as DanceEvent;
const answer = (url: string) => {
  if (url.includes("gone")) return new Response(null, { status: 404 });
  if (url.includes("blocked")) return new Response(null, { status: 403 });
  const type = url.endsWith(".jpg") ? "image/jpeg" : "text/html";
  return new Response("x", { headers: { "content-type": type } });
};

test("dropBrokenLinks leaves a missing source as null", async () => {
  fakeNetwork(answer);
  const result = await dropBrokenLinks(event({ sourceUrl: null }), [
    "https://b.it/ok",
  ]);
  assert.equal(result.sourceUrl, null);
});

test("dropBrokenLinks drops dead links and replaces a dead source", async () => {
  fakeNetwork(answer);
  const result = await dropBrokenLinks(
    event({
      sourceUrl: "https://a.it/gone",
      ticketUrl: "https://a.it/gone",
      imageUrl: "https://a.it/page-not-image",
    }),
    ["https://a.it/gone", "https://b.it/ok"],
  );
  assert.equal(result.sourceUrl, "https://b.it/ok");
  assert.equal(result.ticketUrl, null);
  assert.equal(result.imageUrl, null);
});

test("dropBrokenLinks drops a dead sign-up link", async () => {
  fakeNetwork(answer);
  const result = await dropBrokenLinks(
    event({ signupUrl: "https://a.it/gone" }),
    [],
  );
  assert.equal(result.signupUrl, null);
});

test("dropBrokenLinks keeps links it can't judge", async () => {
  fakeNetwork(answer);
  const links = event({
    ticketUrl: "https://a.it/blocked",
    imageUrl: "https://a.it/p.jpg",
  });
  assert.deepEqual(await dropBrokenLinks(links, []), links);
});

test("dropBrokenLinks never opens a private address", async () => {
  const requested = fakeNetwork(answer, (host) =>
    host === "evil.it" ? "127.0.0.1" : "93.184.216.34",
  );
  const result = await dropBrokenLinks(
    event({
      ticketUrl: "https://evil.it/x",
      imageUrl: "https://10.0.0.1/x.jpg",
    }),
    [],
  );
  assert.equal(result.ticketUrl, null);
  assert.equal(result.imageUrl, null);
  assert.deepEqual(requested, ["https://a.it/ok"]);
});

// --- Links to the event's own page ---

const linksOf = (name: string, date: string, text: string) =>
  ownLinks(finding({ name, date }), [page(text)]);

test("ownLinks finds the event's page among the links of the pages read", () => {
  const own = "https://club.it/eventi/il-padre-xxl-blackout-2026-12-05";
  // The date is in the link: half of the name is enough.
  assert.deepEqual(
    linksOf(
      "IL PADRE XXL - XXKINK",
      "2026-12-05",
      `Scopri (${own}) sab 05 dic`,
    ),
    [own],
  );
  // The date is near the link: all of the name is needed.
  assert.deepEqual(
    linksOf(
      "The Original",
      "2026-12-04",
      "VE4 ORIGINAL https://club.it/the-original/ SA5 x",
    ),
    ["https://club.it/the-original/"],
  );
});

test("ownLinks ignores other editions, other nights and undated links", () => {
  const angels = (text: string) => linksOf("Toilet Angels", "2026-12-04", text);
  for (const text of [
    "04/12 https://t.it/Toilet-Plastic-Surgery-27-11-2026",
    "04/12 https://t.it/Toilet-Angels-27-11-2026",
    "04/12 https://t.it/toilet-boots",
    "https://t.it/toilet-angels",
    "04/12 https://www.instagram.com/toilet-angels/",
    "04/12 https://t.it/toilet-angels.jpg",
    "04/12 http://t.it/toilet-angels",
  ])
    assert.deepEqual(angels(text), [], text);
});

test("ownLinks gives a few links, each once", () => {
  const link = (n: number) => `04/12 https://t${n}.it/toilet-angels `;
  const text = [1, 1, 2, 3, 4].map(link).join("");
  assert.equal(linksOf("Toilet Angels", "2026-12-04", text).length, 2);
  // Not those the event already names.
  const named = finding({
    name: "Toilet Angels",
    date: "2026-12-04",
    sources: "https://www.t1.it/toilet-angels/",
  });
  assert.deepEqual(ownLinks(named, [page(link(1))]), []);
});

test("ownLinks reads the date in the address", () => {
  const angels = (path: string) =>
    linksOf("Toilet Angels", "2026-12-04", `https://t.it/${path}`).length;
  for (const path of [
    "2026/12/04/toilet-angels",
    "20261204-toilet-angels",
    "toilet_angels_04-12-2026",
    "toilet-angels-4.12.2026",
  ])
    assert.equal(angels(path), 1, path);
  for (const path of [
    "2026/04/12/toilet-angels",
    "toilet-angels-2025",
    "toilet-angels-04-12-2025",
  ]) {
    assert.equal(angels(path), 0, path);
    const near = `ven 4 dicembre https://t.it/${path}`;
    assert.deepEqual(linksOf("Toilet Angels", "2026-12-04", near), [], path);
  }
});

test("ownLinks ignores share and chat links", () => {
  for (const url of [
    "https://wa.me/?text=toilet-angels",
    "https://t.it/share?u=toilet-angels",
    "https://api.whatsapp.com/toilet-angels",
    "https://calendar.google.com/toilet-angels",
    "https://x.com/toilet-angels",
  ])
    assert.deepEqual(
      linksOf("Toilet Angels", "2026-12-04", `04/12 ${url}`),
      [],
      url,
    );
});

test("ownLinks puts links with the date first", () => {
  const dated = "https://t.it/Toilet-Angels-04-12-2026";
  const text = `04/12 https://a.it/toilet-angels 04/12 https://b.it/toilet-angels ${dated}`;
  assert.equal(linksOf("Toilet Angels", "2026-12-04", text)[0], dated);
});

test("ownLinks accepts a page named after part of the event, on a dated line", () => {
  const original = (text: string) =>
    linksOf("The Original Enjoy Together", "2026-12-04", text);
  const url = "https://h.it/evento/the-original-2/";
  assert.deepEqual(original(`GI3 NAKED\nVE4 THE ORIGINAL ${url}`), [url]);
  // The date is on another line, or the page is about something else.
  assert.deepEqual(original(`VE4 ALTRO\nTHE ORIGINAL ${url}`), []);
  assert.deepEqual(original("VE4 https://h.it/evento/original-sneakers/"), []);
  assert.deepEqual(original("VE4 https://h.it/original/"), []);
});
