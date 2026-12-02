// Reads the known pages with plain HTTP before the Researcher starts. It is free, takes a
// few seconds, and gets live pages (web_fetch may return copies weeks old). The text goes
// in the Researcher's message; the agent still searches and opens other pages itself.

import { sameUrl, urlsIn, type ReadPage } from "./checks.js";
import type { AgentRole, ProgressListener } from "./progress.js";
import { knownSources } from "./prompts.js";
import { isPublicUrl, leadsToPublicHost } from "./public-url.js";
import type { Finding } from "./review.js";
import type { TimeWindow } from "./time-window.js";

const TIMEOUT_MS = 8_000;
/** Longer pages are cut to this many characters (about 3-4k tokens). */
const MAX_PAGE_CHARS = 12_000;
const MAX_EVENT_DATA = 3_000;
const MAX_LINK_LENGTH = 200;
/** Bytes read from one page at most. */
const MAX_BODY_BYTES = 3_000_000;
const MAX_REDIRECTS = 3;
/** Pages of the events read before the review, at most. */
const MAX_EVENT_PAGES = 15;
// Social profiles need a login; Armani's page needs JavaScript.
const NOT_READABLE =
  /^https:\/\/(www\.)?(instagram|facebook)\.com|^https:\/\/locations\.armani\.com/;

/** Every readable URL in the seed list, up to the list of sources that don't work. */
export function knownPageUrls(sources: string = knownSources): string[] {
  const usable = sources.split("## Sources that do not work")[0] ?? "";
  const urls = usable.match(/https:\/\/[^\s|`)<>,;]+/g) ?? [];
  // A URL such as "https://t.me/s/<channel>" is a pattern, not a page.
  return [...new Set(urls)].filter(
    (url) => !NOT_READABLE.test(url) && !usable.includes(`${url}<`),
  );
}

/**
 * Reads all known pages in parallel. A page that fails has `opened: false`. Then follows
 * the links of listings that have one page per event, and keeps the events of this window.
 */
export async function readKnownPages(
  onProgress: ProgressListener,
  window: TimeWindow,
): Promise<ReadPage[]> {
  const read = await readPages(knownPageUrls(), "researcher", onProgress);
  const known = read.map(({ url, text, opened }) => ({ url, text, opened }));
  const listed = await readPages(
    listedEventUrls(known, window),
    "researcher",
    onProgress,
  );
  const inWindow = (day: string) =>
    day >= window.startDate && day <= window.endDate;
  const thisWeek = listed
    .filter((page) => page.opened && eventDaysOf(page).some(inWindow))
    .map(({ url, text, title, image }) => ({
      url,
      text,
      opened: true,
      shownToResearcher: true,
      eventPage: { title, image },
    }));
  return [...known, ...thisWeek];
}

/**
 * Listings whose links lead to one page per event, with the date in the page's
 * schema.org data. The Researcher used to spend its own page reads on them.
 */
const EVENT_LINKS = [
  /^https:\/\/www\.hotdogclubmilano\.it\/evento\/[\w-]+\/?$/,
  // The date is in the address too, e.g. ".../il-padre-xxl-blackout-2026-12-05".
  /^https:\/\/www\.mainclub\.it\/eventi\/[\w-]+$/,
  // No schema.org data: the date is in the guest list link (see eventDaysOf).
  /^https:\/\/www\.thebeachmilano\.it\/event\/[\w-]+$/,
];
/** The Beach's guest list link, e.g. "booking?action=guest&date=2026-12-06&nid=5283". */
const BEACH_GUEST_LIST =
  /^https:\/\/www\.thebeachmilano\.it\/booking\?action=guest&date=(\d{4}-\d{2}-\d{2})/;

/**
 * Days of a listed event page: its schema.org dates, or for The Beach the date of the
 * first guest list link (the page's own; later ones may belong to related events).
 */
function eventDaysOf(page: { url: string; text: string; eventDays: string[] }) {
  if (
    page.eventDays.length > 0 ||
    new URL(page.url).hostname !== "www.thebeachmilano.it"
  )
    return page.eventDays;
  const day = urlsIn(page.text)
    .map((url) => BEACH_GUEST_LIST.exec(url)?.[1])
    .find((found) => found !== undefined);
  return day ? [day] : [];
}
/** Per listing, so a long one can't crowd out the next. Hot Dog alone links over 20. */
const MAX_LISTED_PAGES = 30;
/** In all: the pages are read at the same time, and a site may block a burst. */
const MAX_LISTED_TOTAL = 60;

/** Event pages linked from the known pages, skipping those dated outside the window. */
export function listedEventUrls(
  pages: ReadPage[],
  window: TimeWindow,
): string[] {
  const seen = new Set(pages.map((page) => sameUrl(page.url)));
  const isEvent = (url: string) => {
    const dated = /(\d{4}-\d{2}-\d{2})\/?$/.exec(url)?.[1];
    return (
      EVENT_LINKS.some((pattern) => pattern.test(url)) &&
      (!dated || (dated >= window.startDate && dated <= window.endDate))
    );
  };
  const urls: string[] = [];
  for (const page of pages.filter((item) => item.opened)) {
    let fromPage = 0;
    for (const url of urlsIn(page.text)) {
      if (fromPage === MAX_LISTED_PAGES || urls.length === MAX_LISTED_TOTAL)
        break;
      // Only links actually followed are marked: a link cut here can come from another page.
      if (!isEvent(url) || seen.has(sameUrl(url))) continue;
      seen.add(sameUrl(url));
      urls.push(url);
      fromPage++;
    }
  }
  return urls;
}

/**
 * Reads the pages the Researcher names for its events: they prove the date, say who the
 * night is for, and hold the poster. Pages an agent opened are read too, since web_fetch
 * gives no image.
 */
export async function readEventPages(
  findings: Finding[],
  pages: ReadPage[],
  onProgress: ProgressListener,
): Promise<ReadPage[]> {
  const seen = new Set([
    ...knownPageUrls().map(sameUrl),
    ...pages.filter((page) => page.eventPage).map((page) => sameUrl(page.url)),
    // Images of read pages, which may have no file extension ("…/poster?v=1").
    ...pages.flatMap((page) =>
      [...page.text.matchAll(/^Image: (\S+)$/gm)].map(([, url]) =>
        sameUrl(url!),
      ),
    ),
  ]);
  const perEvent = findings.map(({ block }) =>
    urlsIn(block).filter((url) => {
      const isNew =
        isPublicUrl(url) &&
        !NOT_READABLE.test(url) &&
        !/\.(jpe?g|png|webp|gif|avif|pdf)\b/i.test(url) &&
        !seen.has(sameUrl(url));
      seen.add(sameUrl(url));
      return isNew;
    }),
  );
  // Every event's first page, then the second ones: the limit must not starve the last.
  const longest = Math.max(0, ...perEvent.map((urls) => urls.length));
  const inTurn = Array.from({ length: longest }, (_, i) =>
    perEvent.flatMap((urls) => urls.slice(i, i + 1)),
  ).flat();
  const read = await readPages(
    inTurn.slice(0, MAX_EVENT_PAGES),
    "reviewer",
    onProgress,
  );
  return read.map(({ url, text, opened, title, image }) =>
    opened
      ? { url, text, opened, eventPage: { title, image } }
      : { url, text, opened },
  );
}

type PageContent = {
  title: string | null;
  text: string;
  image: string | null;
  /** Start days of the page's schema.org events, in Milan time. */
  eventDays: string[];
};

async function readPages(
  urls: string[],
  role: AgentRole,
  onProgress: ProgressListener,
): Promise<(PageContent & { url: string; opened: boolean })[]> {
  return Promise.all(
    urls.map(async (url) => {
      onProgress({ type: "fetch", role, url });
      try {
        const content = pageText(await download(url), url);
        const { title } = content;
        onProgress({ type: "fetch_done", role, url, title });
        return { ...content, url, opened: true };
      } catch (error) {
        const errorCode = error instanceof Error ? error.message : "failed";
        onProgress({
          type: "tool_error",
          role,
          tool: "page",
          target: url,
          errorCode,
        });
        return {
          url,
          text: "",
          opened: false,
          title: null,
          image: null,
          eventDays: [],
        };
      }
    }),
  );
}

/**
 * HTML of a page. Every address, redirects included, must lead to a public host, since
 * some URLs come from the model.
 */
async function download(pageUrl: string): Promise<string> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = pageUrl;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    if (!(await leadsToPublicHost(url, signal)))
      throw new Error("address not allowed");
    const response = await fetch(url, {
      redirect: "manual",
      signal,
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; event-reader)",
        "accept-language": "it,en;q=0.8",
      },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      // Some sites redirect through http: ask for the https page instead.
      url = new URL(location, url).href.replace(/^http:/, "https:");
      continue;
    }
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !/html|^$/.test(type)) {
      await response.body?.cancel();
      throw new Error(
        response.ok ? "not a web page" : `HTTP ${response.status}`,
      );
    }
    return readBody(response);
  }
  throw new Error("too many redirects");
}

async function readBody(response: Response): Promise<string> {
  const charset = /charset="?([\w-]+)/i.exec(
    response.headers.get("content-type") ?? "",
  )?.[1];
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    chunks.push(chunk);
    size += chunk.length;
    if (size > MAX_BODY_BYTES) break;
  }
  const body = Buffer.concat(chunks);
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    // The site gave a charset that doesn't exist.
    return new TextDecoder().decode(body);
  }
}

/** The pages as one block of text for the Researcher. */
export function describePages(pages: ReadPage[]): string {
  return pages
    .map(({ url, text, opened }) =>
      opened
        ? // The page must not be able to close its own block.
          `<page url="${url}">\n${text.replaceAll("</page", "< /page")}\n</page>`
        : `<page url="${url}" error="not read"></page>`,
    )
    .join("\n\n");
}

/** "2026-12-05 23:00": Swedish dates are written the ISO way. */
const MILAN_TIME = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const MAX_EVENT_DESCRIPTION = 300;

/** A date as Milan time: some sites write it in UTC ("22:00+00:00" is 23:00 here). */
function milanTime(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(value))
    return null;
  const date = new Date(value);
  return /T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/.test(value) &&
    !Number.isNaN(date.getTime())
    ? MILAN_TIME.format(date)
    : value.replace("T", " ").slice(0, 16);
}

/** schema.org events in a JSON-LD block, also inside lists and "@graph". */
function eventsIn(json: unknown): Record<string, unknown>[] {
  if (Array.isArray(json)) return json.flatMap(eventsIn);
  if (!json || typeof json !== "object") return [];
  const item = json as Record<string, unknown>;
  const type = [item["@type"]].flat().join(" ");
  return [
    ...(/Event\b/.test(type) ? [item] : []),
    ...eventsIn(item["@graph"] ?? []),
  ];
}

/** First text found in a value that may be text, a list or an object with `key`. */
function textOf(value: unknown, key: string): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return textOf(value[0], key);
  if (value && typeof value === "object")
    return textOf((value as Record<string, unknown>)[key], key);
  return null;
}

/** Lowest price in the offers with its currency, e.g. "25 CHF" (euro if not given). */
function lowestPrice(offers: unknown): string | null {
  const prices = [offers]
    .flat()
    .map((offer) => offer as Record<string, unknown> | null)
    .map((offer) => ({
      price: Number(offer?.price),
      currency: offer?.priceCurrency,
    }))
    .filter(({ price }) => Number.isFinite(price) && price > 0)
    .sort((a, b) => a.price - b.price);
  const [lowest] = prices;
  if (!lowest) return null;
  const { price, currency } = lowest;
  return `${price} ${typeof currency === "string" && currency !== "EUR" ? currency : "€"}`;
}

type EventData = { lines: string[]; days: string[]; image: string | null };

/**
 * One short line per event in the page's JSON-LD blocks, with times in Milan time. A block
 * that isn't valid JSON is kept as it is, as before.
 */
function readEventData(blocks: string[]): EventData {
  const data: EventData = { lines: [], days: [], image: null };
  const images: (string | null)[] = [];
  for (const block of blocks) {
    let events: Record<string, unknown>[];
    try {
      events = eventsIn(JSON.parse(block));
    } catch {
      data.lines.push(block);
      continue;
    }
    for (const event of events) {
      const start = milanTime(event.startDate);
      const end = milanTime(event.endDate);
      const price = lowestPrice(event.offers);
      const description = textOf(event.description, "text");
      const image = textOf(event.image, "url");
      if (start) data.days.push(start.slice(0, 10));
      images.push(image?.startsWith("https:") ? image : null);
      const name = textOf(event.name, "name");
      const venue = textOf(event.location, "name");
      const parts = [
        name && decodeEntities(name),
        start && `${start}${end ? ` to ${end}` : ""} (Milan time)`,
        venue && decodeEntities(venue),
        price && `from ${price}`,
        // Decoded before the cut, which could otherwise split "&#232;".
        description &&
          decodeEntities(description)
            .replace(/\s+/g, " ")
            .slice(0, MAX_EVENT_DESCRIPTION),
      ];
      data.lines.push(parts.filter(Boolean).join(" | "));
    }
  }
  // On a page with several events, the image of one isn't the page's.
  if (images.length === 1) data.image = images[0]!;
  return data;
}

/** Visible text of an HTML page, keeping link targets, post dates and the main image. */
export function pageText(html: string, url: string): PageContent {
  const scanned = scan(html, url);
  const { text: body, title } = scanned;
  const events = readEventData(scanned.eventData);
  const image = scanned.image ?? events.image;
  const eventData = events.lines
    .map((line) => `Event data: ${line}`)
    .join("\n");
  const text = decodeEntities(body)
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();

  // Telegram shows the newest posts last, other pages put the important part first.
  const cut = url.startsWith("https://t.me/")
    ? text.slice(-MAX_PAGE_CHARS)
    : text.slice(0, MAX_PAGE_CHARS);
  const parts = [
    cut,
    eventData.slice(0, MAX_EVENT_DATA),
    image && `Image: ${image}`,
  ];
  return {
    title,
    text: parts.filter(Boolean).join("\n"),
    image,
    eventDays: events.days,
  };
}

const BLOCK_TAGS = new Set(
  "p div li tr h1 h2 h3 h4 h5 h6 br section article".split(" "),
);
/** Elements whose content isn't text to read. */
const SKIPPED_TAGS = new Set(["script", "style", "noscript", "svg"]);
/** Longer tags are cut here before reading their attributes. */
const MAX_TAG_LENGTH = 1_000;

/**
 * Walks the HTML once, from start to end. Regular expressions over the whole page would be
 * shorter, but a hostile page can make them take minutes, and no timeout can stop them.
 */
function scan(html: string, url: string) {
  // Not toLowerCase() on everything: it makes some letters longer, and positions shift.
  const lower = html.replace(/[A-Z]+/g, (text) => text.toLowerCase());
  const missing = new Set<string>();
  /** Position of `what` from `from` on, or -1; never looks twice for what isn't there. */
  const find = (what: string, from: number): number => {
    if (missing.has(what)) return -1;
    const at = lower.indexOf(what, from);
    if (at === -1) missing.add(what);
    return at;
  };

  const out: string[] = [];
  // Every link is shown once, or twice if a picture's link comes back with a name.
  const seenLinks = new Set<string>();
  const namedLinks = new Set<string>();
  let link: { href: string; from: number } | null = null;
  let inHead = false;
  let title: string | null = null;
  let image: string | null = null;
  const eventData: string[] = [];

  let at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (!inHead) out.push(html.slice(at, open === -1 ? undefined : open));
    if (open === -1) break;

    if (html.startsWith("<!--", open)) {
      const end = find("-->", open + 4);
      at = end === -1 ? html.length : end + 3;
      continue;
    }
    const end = find(">", open);
    if (end === -1) break;
    const tag = html.slice(open, Math.min(end, open + MAX_TAG_LENGTH));
    const name = /^<\/?([a-z][a-z0-9]*)/i.exec(tag)?.[1]?.toLowerCase() ?? "";
    const closing = tag.startsWith("</");
    at = end + 1;

    if (!closing && (SKIPPED_TAGS.has(name) || name === "title")) {
      const close = find(`</${name}`, at);
      const content = close === -1 ? "" : html.slice(at, close);
      if (name === "title")
        title ??= decodeEntities(content.slice(0, 300)).trim();
      // Machine-readable event data (schema.org), when a page has it.
      if (/ld\+json/i.test(tag) && /"@type":\s*"\w*Event"/.test(content))
        eventData.push(content);
      if (close !== -1) at = close;
      continue;
    }
    if (name === "head") inHead = !closing && find("</head", at) !== -1;
    if (name === "body") inHead = false;
    if (name === "meta" && !closing) image ??= sharedImage(tag);
    if (inHead) continue;

    if (name === "a" && !closing) {
      const href = attribute(tag, "href");
      link = href ? { href, from: out.length } : null;
      out.push(" ");
    } else if (name === "a" && link) {
      const label = out.slice(link.from).join("");
      const target = absoluteLink(decodeEntities(link.href), url);
      const hasName = label.trim() !== "";
      // Some links only repeat their own URL as text.
      const repeated = label.includes(link.href);
      if (
        target &&
        !repeated &&
        !(hasName ? namedLinks : seenLinks).has(target)
      ) {
        seenLinks.add(target);
        if (hasName) namedLinks.add(target);
        out.push(` (${target}) `);
      } else out.push(" ");
      link = null;
    } else {
      const date = name === "time" ? attribute(tag, "datetime") : null;
      out.push(date ? ` [${date}] ` : BLOCK_TAGS.has(name) ? "\n" : " ");
    }
  }
  return { text: out.join(""), title, image, eventData };
}

/** Value of an attribute in an opening tag, in double or single quotes. */
function attribute(tag: string, name: string): string | null {
  for (const [, key, double, single] of tag.matchAll(
    /\s([a-z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
  ))
    if (key!.toLowerCase() === name) return double ?? single ?? null;
  return null;
}

/** The image the page shows when shared, if this meta tag holds it. */
function sharedImage(tag: string): string | null {
  const key = attribute(tag, "property") ?? attribute(tag, "name");
  if (key?.toLowerCase() !== "og:image") return null;
  const content = attribute(tag, "content");
  return content?.startsWith("https:") ? decodeEntities(content) : null;
}

/** An https link to another page, or null for anchors, scripts and very long URLs. */
function absoluteLink(href: string, base: string): string | null {
  // Anchors, and Telegram's hashtag searches and links to its own posts.
  if (href.startsWith("#") || /^\?q=|^https:\/\/t\.me\/\w+\/\d+$/.test(href))
    return null;
  try {
    const link = new URL(href, base);
    link.hash = "";
    const text = link.href;
    return link.protocol === "https:" &&
      text !== base &&
      text.length <= MAX_LINK_LENGTH
      ? text
      : null;
  } catch {
    return null;
  }
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  agrave: "à",
  egrave: "è",
  eacute: "é",
  igrave: "ì",
  ograve: "ò",
  ugrave: "ù",
  euro: "€",
  bull: "•",
  hellip: "…",
  ndash: "–",
  mdash: "—",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[\da-f]+|\w+);/gi, (match, code: string) => {
    if (!code.startsWith("#")) return ENTITIES[code.toLowerCase()] ?? match;
    const value = /^#x/i.test(code)
      ? parseInt(code.slice(2), 16)
      : parseInt(code.slice(1), 10);
    return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : match;
  });
}
