// Instagram, Telegram and site links of a night, its organiser or its venue. Instagram
// needs a login, so its links come from pages our code already read (Linktree, venue
// sites, event pages), with no tokens. A page also links DJs, ticket sites and other
// nights, so a link is kept only if its handle looks like the night, organiser or venue.

import type { EventLink, LinkKind } from "../shared/event.js";
import { NOT_A_PAGE, sameUrl, urlsIn, type ReadPage } from "./checks.js";
import { slug } from "./text.js";

/** Links of one kind on a card, at most: the night's and the venue's. */
const MAX_PER_KIND = 2;
const KIND_ORDER: LinkKind[] = ["instagram", "telegram", "website"];

/** First parts of Instagram addresses that are not profiles (posts, reels, stories). */
const INSTAGRAM_PAGES =
  /^(?:p|reel|reels|tv|explore|stories|accounts|direct|about|legal|developer|web|ar|s)$/i;
const INSTAGRAM =
  /^https:\/\/(?:www\.|m\.)?instagram\.com\/([\w.]{1,30})\/?(?:[?#].*)?$/i;
/** A public channel or its preview page; not a post, an invite (t.me/+...) or a tool. */
const TELEGRAM =
  /^https:\/\/(?:www\.)?(?:t|telegram)\.me\/(?:s\/)?(\w{5,32})\/?(?:[?#].*)?$/i;
const TELEGRAM_PAGES = /^(?:joinchat|share|addstickers|addemoji|proxy|iv)$/i;
const LINKTREE =
  /^https:\/\/(?:www\.)?linktr\.ee\/([\w.]{2,40})\/?(?:[?#].*)?$/i;

type Profile = EventLink & {
  /** The part of the address that names the owner: "hotdogclubmilano". */
  handle: string;
};

/**
 * The profile or site an address belongs to, without tracking parameters, or null for a
 * post, a chat, a file or anything not https.
 */
export function profileOf(url: string): Profile | null {
  const instagram = INSTAGRAM.exec(url)?.[1];
  if (instagram)
    return INSTAGRAM_PAGES.test(instagram)
      ? null
      : {
          kind: "instagram",
          url: `https://www.instagram.com/${instagram.toLowerCase()}/`,
          handle: instagram.toLowerCase(),
        };
  const telegram = TELEGRAM.exec(url)?.[1];
  if (telegram)
    return TELEGRAM_PAGES.test(telegram)
      ? null
      : {
          kind: "telegram",
          url: `https://t.me/${telegram.toLowerCase()}`,
          handle: telegram.toLowerCase(),
        };
  const linktree = LINKTREE.exec(url)?.[1];
  if (linktree)
    return {
      kind: "website",
      url: `https://linktr.ee/${linktree.toLowerCase()}`,
      handle: linktree.toLowerCase(),
    };
  if (!url.startsWith("https://") || NOT_A_PAGE.test(url)) return null;
  try {
    const { hostname } = new URL(url);
    // "www.hotdogclubmilano.it" is "hotdogclubmilano".
    const labels = hostname.split(".");
    const handle = labels.length > 1 ? labels.at(-2)! : "";
    return handle
      ? { kind: "website", url: `https://${hostname}/`, handle }
      : null;
  } catch {
    return null;
  }
}

/** Words too common to tie a handle to a night: "club" is in half of them. */
const COMMON_WORDS = new Set(
  "club bar disco cafe the party night serata festa gay queer milano milan official live music sauna della delle dello degli event events".split(
    " ",
  ),
);

/**
 * True if the handle contains the name, or one of its uncommon words of 4+ letters. A name
 * made only of common words ("Disco Party") ties nothing.
 */
function belongsTo(handle: string, name: string): boolean {
  const target = slug(handle).replaceAll("-", "");
  const words = slug(name).split("-");
  const whole = words.join("");
  if (words.every((word) => COMMON_WORDS.has(word))) return false;
  return (
    (whole.length >= 4 && target.includes(whole)) ||
    words.some(
      (word) =>
        word.length >= 4 && !COMMON_WORDS.has(word) && target.includes(word),
    )
  );
}

/**
 * The links among `urls` whose handle looks like one of `names` (night, organiser, venue,
 * best first), sorted by that order, then Instagram, Telegram, site. Each address once.
 */
export function eventLinks(urls: string[], names: string[]): EventLink[] {
  const found = new Map<string, { link: EventLink; rank: number }>();
  for (const url of urls) {
    const profile = profileOf(url);
    if (!profile || found.has(profile.url)) continue;
    const rank = names.findIndex((name) => belongsTo(profile.handle, name));
    if (rank >= 0)
      found.set(profile.url, {
        link: { kind: profile.kind, url: profile.url },
        rank,
      });
  }
  const sorted = [...found.values()].sort(
    (a, b) =>
      a.rank - b.rank ||
      KIND_ORDER.indexOf(a.link.kind) - KIND_ORDER.indexOf(b.link.kind),
  );
  return withLimit(sorted.map(({ link }) => link));
}

/** Each address once, at most `MAX_PER_KIND` of each kind, in the order given. */
export function withLimit(links: EventLink[]): EventLink[] {
  const seen = new Set<string>();
  const kept: EventLink[] = [];
  for (const link of links) {
    const ofKind = kept.filter((item) => item.kind === link.kind).length;
    if (seen.has(link.url) || ofKind >= MAX_PER_KIND) continue;
    seen.add(link.url);
    kept.push(link);
  }
  return kept;
}

/**
 * Links in the pages read in this run (by our code or by web_fetch) that the event's block
 * names, and those pages' own addresses. A link an agent only wrote is not used: it may be
 * made up.
 */
export function linksInPages(
  block: string,
  pages: ReadPage[],
  names: string[],
): EventLink[] {
  const cited = new Set(urlsIn(block).map(sameUrl));
  const urls = pages
    .filter((page) => page.opened && page.text && cited.has(sameUrl(page.url)))
    .flatMap((page) => [page.url, ...urlsIn(page.text)]);
  return eventLinks(urls, names);
}
