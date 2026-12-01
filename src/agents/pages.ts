// Reads the known pages with plain HTTP before the Researcher starts. It is free, takes a
// few seconds, and gets live pages (web_fetch may return copies weeks old). The text goes
// in the Researcher's message; the agent still searches and opens other pages itself.

import type { ReadPage } from "./checks.js";
import type { ProgressListener } from "./progress.js";
import { knownSources } from "./prompts.js";

const TIMEOUT_MS = 8_000;
/** Longer pages are cut to this many characters (about 3-4k tokens). */
const MAX_PAGE_CHARS = 12_000;
const MAX_LINK_LENGTH = 200;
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

/** Reads all known pages in parallel. A page that fails has `opened: false`. */
export async function readKnownPages(
  onProgress: ProgressListener,
): Promise<ReadPage[]> {
  return Promise.all(
    knownPageUrls().map(async (url) => {
      onProgress({ type: "fetch", role: "researcher", url });
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: {
            "user-agent": "Mozilla/5.0 (compatible; event-reader)",
            "accept-language": "it,en;q=0.8",
          },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const { title, text } = pageText(await response.text(), url);
        onProgress({ type: "fetch_done", role: "researcher", url, title });
        return { url, text, opened: true };
      } catch (error) {
        const errorCode = error instanceof Error ? error.message : "failed";
        onProgress({
          type: "tool_error",
          role: "researcher",
          tool: "page",
          target: url,
          errorCode,
        });
        return { url, text: "", opened: false };
      }
    }),
  );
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

/** Visible text of an HTML page, keeping link targets, post dates and the main image. */
export function pageText(
  html: string,
  url: string,
): { title: string | null; text: string } {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const image = /<meta[^>]+property="og:image"[^>]+content="(https:[^"]+)"/i;
  const imageUrl = image.exec(html)?.[1];
  // Machine-readable event data (schema.org), when a page has it.
  const eventData = [
    ...html.matchAll(
      /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi,
    ),
  ]
    .map((match) => match[1] ?? "")
    .filter((json) => /"@type":\s*"\w*Event"/.test(json))
    .join("\n");

  const seenLinks = new Set<string>();
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<time[^>]+datetime="([^"]+)"[^>]*>/gi, " [$1] ")
    .replace(
      /<a\b[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,
      (_match, href: string, label: string) => {
        const link = absoluteLink(decodeEntities(href), url);
        // Some links only repeat their own URL as text.
        const repeated = link && label.includes(href);
        if (!link || repeated || seenLinks.has(link)) return ` ${label} `;
        seenLinks.add(link);
        return ` ${label} (${link}) `;
      },
    )
    .replace(/<\/?(p|div|li|tr|h\d|br|section|article)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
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
    eventData && `Event data: ${eventData.slice(0, 3000)}`,
    imageUrl && `Image: ${decodeEntities(imageUrl)}`,
  ];
  return {
    title: title ? decodeEntities(title).trim() : null,
    text: parts.filter(Boolean).join("\n"),
  };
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
