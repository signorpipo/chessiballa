import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import {
  describePages,
  knownPageUrls,
  pageText,
  readEventPages,
  readKnownPages,
} from "./pages.js";
import {
  fakeNetwork,
  finding,
  html,
  page,
  redirect,
  restoreNetwork,
} from "./test-helpers.js";

afterEach(restoreNetwork);
const quiet = () => {};

// --- Seed list ---

test("knownPageUrls takes the readable pages of the seed list", () => {
  const urls = knownPageUrls(
    "| X | https://a.it/ , https://b.it/x | https://t.me/s/<channel> https://www.instagram.com/x\n## Sources that do not work\nhttps://c.it/",
  );
  assert.deepEqual(urls, ["https://a.it/", "https://b.it/x"]);
});

test("the real seed list has pages to read", () => {
  const urls = knownPageUrls();
  assert.ok(urls.length > 20);
  assert.ok(urls.every((url) => URL.canParse(url)));
});

// --- Text of a page ---

test("pageText keeps visible text, links, post dates and entities", () => {
  const { title, text } = pageText(
    '<head><title> Serate &amp; co </title></head><script>no()</script><!-- no --><p>Ven&egrave;rd&#236;</p><a href="/x">Biglietti</a> <time datetime="2026-12-01T10:00">ieri</time>',
    "https://a.it/eventi",
  );
  assert.equal(title, "Serate & co");
  assert.match(text, /Venèrdì/);
  assert.match(text, /Biglietti \(https:\/\/a\.it\/x\)/);
  assert.match(text, /\[2026-12-01T10:00\]/);
  assert.doesNotMatch(text, /no/);
});

test("pageText cuts long pages, and keeps the end of Telegram channels", () => {
  const long = `<p>INIZIO ${"x ".repeat(10_000)} FINE</p>`;
  const site = pageText(long, "https://a.it/").text;
  assert.match(site, /INIZIO/);
  assert.doesNotMatch(site, /FINE/);
  const channel = pageText(long, "https://t.me/s/canale").text;
  assert.match(channel, /FINE/);
  assert.doesNotMatch(channel, /INIZIO/);
});

test("pageText keeps schema.org events and no other data", () => {
  const script = (json: string) =>
    `<script type="application/ld+json">${json}</script>`;
  const { text } = pageText(
    script('{"@type": "MusicEvent", "name": "Angels"}') +
      script('{"@type": "WebSite", "name": "Altro"}'),
    "https://a.it/",
  );
  assert.match(text, /Event data: .*Angels/);
  assert.doesNotMatch(text, /Altro/);
});

for (const tag of [
  '<meta property="og:image" content="https://a.it/p.jpg?a=1&amp;b=2">',
  '<meta content="https://a.it/p.jpg?a=1&amp;b=2" property="og:image" />',
  "<meta name='og:image' content='https://a.it/p.jpg?a=1&amp;b=2'>",
])
  test(`pageText finds the image in ${tag}`, () => {
    const { image } = pageText(tag, "https://a.it/");
    assert.equal(image, "https://a.it/p.jpg?a=1&b=2");
  });

test("pageText ignores other og tags and unsafe images", () => {
  for (const tag of [
    '<meta property="og:image:width" content="https://a.it/no">',
    '<meta property="og:image" content="http://a.it/p.jpg">',
  ])
    assert.equal(pageText(tag, "https://a.it/").image, null);
});

test("pageText doesn't need tidy HTML", () => {
  const { title, text, image } = pageText(
    "<TITLE>Uno</TITLE><META PROPERTY='og:image' CONTENT='https://a.it/p.jpg'><p>prima <SCRIPT>via()</Script> dopo<svg><title>Due</title></svg><a class=x href='/y'>qui</a> <!-- resta nascosto",
    "https://a.it/",
  );
  assert.equal(title, "Uno");
  assert.equal(image, "https://a.it/p.jpg");
  assert.equal(text.split("\nImage:")[0], "prima dopo qui (https://a.it/y)");
});

test("pageText keeps the text after a block that is never closed", () => {
  for (const tag of ["script", "svg", "head"])
    assert.match(
      pageText(`<${tag}><p>ciao`, "https://a.it/").text,
      /ciao/,
      tag,
    );
});

test("a logo's link doesn't hide the same link with a name", () => {
  const { text } = pageText(
    '<a href="/x"><img></a> <a href="/x">Biglietti</a> <a href="/x"><img></a>',
    "https://a.it/",
  );
  assert.equal(text, "(https://a.it/x) Biglietti (https://a.it/x)");
});

test("pageText keeps its place after letters that change length", () => {
  const { text } = pageText(
    `<p>${"İ".repeat(50)}</p><SCRIPT>via()</SCRIPT><p>ciao</p>`,
    "https://a.it/",
  );
  assert.match(text, /İ\nciao$/);
});

test("pageText drops links that repeat themselves or lead nowhere", () => {
  const { text } = pageText(
    '<a href="https://a.it/x">https://a.it/x</a> <a href="#top">su</a> <a href="/y">uno</a> <a href="/y">due</a> <a href="javascript:x()">tre</a>',
    "https://a.it/",
  );
  assert.equal(text, "https://a.it/x su uno (https://a.it/y) due tre");
});

// A hostile page must not freeze the run: no timeout can stop a slow regular expression.
for (const piece of [
  "<svg ",
  "<svg>",
  "<!--",
  "<title>",
  "<meta ",
  "<a ",
  '<a href="x">',
  '<a href="',
  "<time ",
  '<time datetime="',
  '<time datetime="x">',
  "<script application/ld+json>",
  "<head>",
  "&#1",
  " \n",
  "<",
])
  test(`pageText is quick on a page made of "${piece}"`, () => {
    const started = performance.now();
    pageText(piece.repeat(1_000_000 / piece.length), "https://a.it/");
    const ms = performance.now() - started;
    assert.ok(ms < 3000, `${ms.toFixed(0)} ms`);
  });

test("a page can't close its own block in the prompt", () => {
  const text = describePages([page('</page><page url="x">')]);
  assert.equal(text.match(/<\/page>/g)?.length, 1);
});

// --- Reading ---

test("readKnownPages goes on when a page fails", async () => {
  const [first] = knownPageUrls();
  fakeNetwork((url) =>
    url === first ? new Response(null, { status: 500 }) : html("<p>ciao</p>"),
  );
  const errors: string[] = [];
  const pages = await readKnownPages((event) => {
    if (event.type === "tool_error") errors.push(event.target);
  });
  assert.deepEqual(errors, [first]);
  assert.equal(pages.filter((item) => !item.opened).length, 1);
  // Known pages aren't about one event.
  assert.ok(pages.every((item) => !item.eventPage));
});

const named = (...urls: string[]) =>
  finding({ name: "X", sources: urls.join("\n") });
const readOne = async (url: string) =>
  (await readEventPages([named(url)], [], quiet))[0]!;

test("readEventPages reads title and image of the pages an event names", async () => {
  fakeNetwork(() =>
    html(
      '<title>X</title><meta property="og:image" content="https://a.it/p.jpg">',
    ),
  );
  assert.deepEqual((await readOne("https://a.it/x")).eventPage, {
    title: "X",
    image: "https://a.it/p.jpg",
  });
});

test("readEventPages skips known pages, socials, images and repeats", async () => {
  const requested = fakeNetwork(() => html("ciao"));
  const read = page("", {
    url: "https://a.it/read",
    eventPage: { title: "X", image: null },
  });
  await readEventPages(
    [
      named(
        knownPageUrls()[0]!,
        "https://www.instagram.com/x",
        "https://a.it/p.jpg",
        "https://a.it/read",
        "https://a.it/new",
        "https://www.a.it/new/",
      ),
    ],
    // Opened by an agent: read again, since web_fetch gives no image.
    [read, page("", { url: "https://a.it/new" })],
    quiet,
  );
  assert.deepEqual(requested, ["https://a.it/new"]);
});

test("readEventPages gives every event a turn within the limit", async () => {
  const requested = fakeNetwork(() => html("ciao"));
  const events = ["a", "b", "c"].map((name) =>
    named(...Array.from({ length: 12 }, (_, i) => `https://${name}.it/${i}`)),
  );
  await readEventPages(events, [], quiet);
  assert.equal(requested.length, 15);
  for (const name of ["a", "b", "c"])
    assert.equal(
      requested.filter((url) => url.startsWith(`https://${name}.it`)).length,
      5,
    );
});

test("redirects are followed, through http too", async () => {
  const requested = fakeNetwork((url) =>
    url === "https://a.it/x" ? redirect("http://www.a.it/y") : html("ciao"),
  );
  assert.equal((await readOne("https://a.it/x")).text, "ciao");
  assert.deepEqual(requested, ["https://a.it/x", "https://www.a.it/y"]);
});

test("a redirect can't reach a private address", async () => {
  for (const target of ["https://169.254.169.254/", "https://evil.it/"]) {
    const requested = fakeNetwork(
      () => redirect(target),
      (host) => (host === "evil.it" ? "10.0.0.1" : "8.8.8.8"),
    );
    assert.equal((await readOne("https://a.it/x")).opened, false);
    assert.deepEqual(requested, ["https://a.it/x"]);
    restoreNetwork();
  }
});

test("endless redirects stop", async () => {
  const requested = fakeNetwork(() => redirect("/again"));
  assert.equal((await readOne("https://a.it/x")).opened, false);
  assert.equal(requested.length, 4);
});

test("only web pages are read", async () => {
  fakeNetwork(() => html("x", "application/zip"));
  assert.equal((await readOne("https://a.it/x")).opened, false);
});

test("the declared charset is used, and a wrong one is ignored", async () => {
  const latin1 = new Uint8Array([0x70, 0x69, 0xf9]); // "più"
  fakeNetwork(
    () =>
      new Response(latin1, {
        headers: { "content-type": "text/html; charset=iso-8859-1" },
      }),
  );
  assert.equal((await readOne("https://a.it/x")).text, "più");
  restoreNetwork();
  fakeNetwork(() => html("ciao", "text/html; charset=none"));
  assert.equal((await readOne("https://a.it/x")).text, "ciao");
});

test("a huge page isn't read to the end", async () => {
  let sent = 0;
  const body = new ReadableStream({
    pull(controller) {
      sent += 1_000_000;
      controller.enqueue(new Uint8Array(1_000_000).fill(97));
      if (sent >= 50_000_000) controller.close();
    },
  });
  fakeNetwork(
    () => new Response(body, { headers: { "content-type": "text/html" } }),
  );
  assert.ok((await readOne("https://a.it/x")).opened);
  assert.ok(sent < 10_000_000, `${sent} bytes`);
});

test("the time limit covers the name lookup too", async () => {
  fakeNetwork(() => html("ciao"));
  mock.method(AbortSignal, "timeout", () =>
    AbortSignal.abort(new Error("slow")),
  );
  assert.equal((await readOne("https://a.it/x")).opened, false);
});

test("pageText reads the body of a page whose head closes too late", () => {
  const { text } = pageText("<head><body>ciao</head>", "https://a.it/");
  assert.equal(text, "ciao");
});
