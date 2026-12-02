import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import {
  describePages,
  knownPageUrls,
  listedEventUrls,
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
  TUESDAY_WINDOW,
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

const ldJson = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

test("pageText sums up schema.org events in Milan time", () => {
  const { text, eventDays, image } = pageText(
    ldJson({
      "@graph": [
        { "@type": "WebPage", name: "Pagina" },
        {
          "@type": "Event",
          name: "The Original &#232; qui",
          startDate: "2026-12-04T22:30:00+01:00",
          endDate: "2026-12-05T03:30:00+01:00",
          location: { "@type": "NightClub", name: "Hot Dog Club" },
          offers: [{ price: 500 }, { price: "15" }, { price: 0 }],
          image: ["https://a.it/p.jpg"],
          description: "Serata\n\n live",
        },
      ],
    }) +
      // Some sites write the time in UTC.
      ldJson({
        "@type": "MusicEvent",
        name: "Il Padre",
        startDate: "2026-12-05T22:00:00+00:00",
      }),
    "https://a.it/",
  );
  assert.equal(
    text,
    [
      "Event data: The Original è qui | 2026-12-04 22:30 to 2026-12-05 03:30 (Milan time) | Hot Dog Club | from 15 € | Serata live",
      "Event data: Il Padre | 2026-12-05 23:00 (Milan time)",
    ].join("\n"),
  );
  assert.deepEqual(eventDays, ["2026-12-04", "2026-12-05"]);
  // Two events: neither image is the page's.
  assert.equal(image, null);
});

test("pageText keeps dates without a time zone as written, and broken data as it is", () => {
  const { text, eventDays } = pageText(
    ldJson({ "@type": "Event", name: "A", startDate: "2026-12-05T23:00" }) +
      `<script type="application/ld+json">{"@type": "Event", "name": "B",</script>`,
    "https://a.it/",
  );
  assert.match(text, /Event data: A \| 2026-12-05 23:00 \(Milan time\)/);
  assert.match(text, /Event data: \{"@type": "Event", "name": "B",/);
  assert.deepEqual(eventDays, ["2026-12-05"]);
});

test("pageText takes an event's image only when the page has one event", () => {
  const event = (name: string) =>
    ldJson({ "@type": "Event", name, image: `https://a.it/${name}.jpg` });
  assert.equal(
    pageText(event("a"), "https://a.it/").image,
    "https://a.it/a.jpg",
  );
  const { text, image } = pageText(event("a") + event("b"), "https://a.it/");
  assert.equal(image, null);
  assert.doesNotMatch(text, /Image:/);
});

test("pageText cuts a description after decoding it, and gives the price's currency", () => {
  const { text } = pageText(
    ldJson({
      "@type": "Event",
      name: "A",
      description: `${"x".repeat(296)}&#232;&#232;&#232;`,
      offers: { price: 25, priceCurrency: "CHF" },
    }),
    "https://a.it/",
  );
  assert.ok(text.endsWith(`from 25 CHF | ${"x".repeat(296)}èèè`), text);
});

test("pageText prefers the shared image to the event's", () => {
  const { image } = pageText(
    '<meta property="og:image" content="https://a.it/og.jpg">' +
      ldJson({ "@type": "Event", name: "A", image: "https://a.it/ev.jpg" }),
    "https://a.it/",
  );
  assert.equal(image, "https://a.it/og.jpg");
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
  }, TUESDAY_WINDOW);
  assert.deepEqual(errors, [first]);
  assert.equal(pages.filter((item) => !item.opened).length, 1);
  // Known pages aren't about one event.
  assert.ok(pages.every((item) => !item.eventPage));
});

test("listedEventUrls follows event links of listings, once, within the window", () => {
  const listing = page(
    [
      "https://www.hotdogclubmilano.it/evento/the-original/",
      "https://www.hotdogclubmilano.it/evento/the-original/",
      "https://www.hotdogclubmilano.it/eventi-serate/",
      "https://www.mainclub.it/eventi/il-padre-2026-12-05",
      "https://www.mainclub.it/eventi/trap-2026-12-11",
      "https://a.it/evento/x/",
    ]
      .map((url) => `(${url})`)
      .join(" "),
    { url: "https://www.hotdogclubmilano.it/eventi-serate/" },
  );
  const closed = page("(https://www.mainclub.it/eventi/altro)", {
    opened: false,
  });
  assert.deepEqual(listedEventUrls([listing, closed], TUESDAY_WINDOW), [
    "https://www.hotdogclubmilano.it/evento/the-original/",
    "https://www.mainclub.it/eventi/il-padre-2026-12-05",
  ]);
});

test("listedEventUrls follows a long listing", () => {
  const links = Array.from(
    { length: 25 },
    (_, i) => `(https://www.hotdogclubmilano.it/evento/e${i}/)`,
  );
  const listing = page(links.join(" "), { url: "https://a.it/" });
  assert.equal(listedEventUrls([listing], TUESDAY_WINDOW).length, 25);
});

test("listedEventUrls doesn't let a long listing crowd out the next one", () => {
  const links = Array.from(
    { length: 40 },
    (_, i) => `(https://www.hotdogclubmilano.it/evento/e${i}/)`,
  );
  const hotDog = page(links.join(" "), { url: "https://a.it/" });
  const mainClub = page(
    "(https://www.mainclub.it/eventi/il-padre-2026-12-05)",
    {
      url: "https://b.it/",
    },
  );
  assert.ok(
    listedEventUrls([hotDog, mainClub], TUESDAY_WINDOW).includes(
      "https://www.mainclub.it/eventi/il-padre-2026-12-05",
    ),
  );
});

const hotDogLinks = (from: number, count: number) =>
  Array.from(
    { length: count },
    (_, i) => `(https://www.hotdogclubmilano.it/evento/e${from + i}/)`,
  ).join(" ");

test("listedEventUrls still follows a link cut from one listing if another has it", () => {
  const long = page(hotDogLinks(0, 31), { url: "https://a.it/" });
  const other = page(hotDogLinks(30, 1), { url: "https://b.it/" });
  const urls = listedEventUrls([long, other], TUESDAY_WINDOW);
  assert.ok(urls.includes("https://www.hotdogclubmilano.it/evento/e30/"));
});

test("listedEventUrls follows 60 pages at most in all", () => {
  const listings = [0, 30, 60].map((from, i) =>
    page(hotDogLinks(from, 30), { url: `https://l${i}.it/` }),
  );
  assert.equal(listedEventUrls(listings, TUESDAY_WINDOW).length, 60);
});

test("readEventPages doesn't open the images of pages already read", async () => {
  const requested = fakeNetwork(() => html("ciao"));
  const poster = "https://club.it/poster?v=1";
  await readEventPages(
    [named(poster, "https://club.it/serata")],
    [page(`Event data: X\nImage: ${poster}`, { url: "https://club.it/x" })],
    quiet,
  );
  assert.deepEqual(requested, ["https://club.it/serata"]);
});

test("readKnownPages adds the listed event pages of this window", async () => {
  const [first] = knownPageUrls();
  const event = (date: string) =>
    html(
      `<title>Serata</title>${ldJson({ "@type": "Event", name: "Serata", startDate: date })}`,
    );
  const requested = fakeNetwork((url) => {
    if (url === first)
      return html(
        '<a href="https://www.hotdogclubmilano.it/evento/a/">a</a>' +
          '<a href="https://www.hotdogclubmilano.it/evento/b/">b</a>' +
          '<a href="https://www.hotdogclubmilano.it/evento/c/">c</a>',
      );
    if (url.endsWith("/a/")) return event("2026-12-04T22:30:00+01:00");
    if (url.endsWith("/b/")) return event("2026-12-11T22:30:00+01:00");
    return html("<p>niente</p>");
  });
  const pages = await readKnownPages(quiet, TUESDAY_WINDOW);
  assert.ok(requested.includes("https://www.hotdogclubmilano.it/evento/b/"));
  const added = pages.filter((item) => item.eventPage);
  assert.deepEqual(
    added.map(({ url, shownToResearcher, eventPage }) => ({
      url,
      shownToResearcher,
      eventPage,
    })),
    [
      {
        url: "https://www.hotdogclubmilano.it/evento/a/",
        shownToResearcher: true,
        eventPage: { title: "Serata", image: null },
      },
    ],
  );
  assert.match(added[0]!.text, /Event data: Serata \| 2026-12-04 22:30/);
});

test("readKnownPages dates The Beach's event pages by their guest list link", async () => {
  const [first] = knownPageUrls();
  const beach = "https://www.thebeachmilano.it/event/";
  const link = (date: string) =>
    `<a href="https://www.thebeachmilano.it/booking?action=guest&amp;date=${date}&amp;nid=1">GUESTLIST</a>`;
  const guestList = (...dates: string[]) =>
    html(`<title>Party</title>${dates.map(link).join("")}`);
  fakeNetwork((url) => {
    if (url === first)
      return html(
        ["sunday-party-57", "next-sunday-58", "related-59", "no-list-60"]
          .map((path) => `<a href="${beach}${path}">x</a>`)
          .join(""),
      );
    if (url.endsWith("-57")) return guestList("2026-12-06");
    if (url.endsWith("-58")) return guestList("2026-12-13");
    // Only the page's own guest list counts, not those of related events.
    if (url.endsWith("-59")) return guestList("2026-12-13", "2026-12-06");
    return html("<title>Capodanno</title><p>biglietti</p>");
  });
  const pages = await readKnownPages(quiet, TUESDAY_WINDOW);
  assert.deepEqual(
    pages.filter((item) => item.eventPage).map(({ url }) => url),
    [`${beach}sunday-party-57`],
  );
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
