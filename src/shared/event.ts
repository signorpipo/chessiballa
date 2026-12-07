// Shape of one event card, shared by the server (which produces it) and the page (which
// renders it). The code in src/agents/cards.ts builds it; the Formatter agent writes only the
// texts (src/agents/prompts/card-text-schema.json).

/** How sure we are that the event happens on that date. */
export type Certainty = "confirmed" | "recurring" | "unverified";

/**
 * What kind of place or night it is. `dance` goes in the main list; the others are
 * "extras" (no dancing) shown in their own section.
 */
export type EventKind = "dance" | "cruising" | "sauna" | "bar";

/**
 * A guest list or online sign-up before the night: `required` if a source says you can't
 * get in without it, `optional` if one exists but isn't said to be needed (it often buys a
 * drink or a lower price), `no` if a source says there is no list.
 */
export type Signup = "required" | "optional" | "no";

export type LinkKind = "instagram" | "website" | "telegram";

/**
 * A profile or site of the night, its organiser or its venue (https:// only, no post links
 * or tracking parameters). The page shows it as a plain link, never an embed.
 */
export type EventLink = { kind: LinkKind; url: string };

/** Extra information for the expanded card. */
export type EventDetails = {
  /** More image URLs (https:// only). */
  images: string[];
  djs: string[];
  performers: string[];
  /** Short tags about the crowd, e.g. "bear", "giovani". */
  crowd: string[];
  /** Short music tags, e.g. "pop", "techno". */
  music: string[];
  dressCode: string | null;
  /** Practical notes, e.g. shuttle, cloakroom, free entry before a time. */
  notes: string | null;
};

export type DanceEvent = {
  /** Slug of name and date, e.g. "toilet-club-2026-11-27". */
  id: string;
  kind: EventKind;
  /** A place with regular opening hours (a sauna, a bar), shown without a date. */
  isPlace: boolean;
  /** Hours of a place, e.g. "Mar-sab 17-02"; null for a night or if unknown. */
  openingHours: string | null;
  name: string;
  venue: string;
  address: string | null;
  town: string;
  /** Local start, ISO 8601: "2026-11-28T23:00", or just "2026-11-28" if the time is unknown. */
  startsAt: string;
  /** Local end in the same format, or null. */
  endsAt: string | null;
  /** Free text, e.g. "15 € con drink" or "gratis"; null if unknown. */
  price: string | null;
  /** Entry needs a membership card (members-only club); null if unknown. */
  cardNeeded: boolean | null;
  /** The card, e.g. "ARCO" or "ARCI"; null if unknown or the source only says "soci". */
  cardName: string | null;
  /** How to get the card, in Italian; null if unknown. */
  cardNote: string | null;
  /** Guest list or online sign-up before the night; null if unknown (see `Signup`). */
  signup: Signup | null;
  /** The form, account or list page (https:// only), or null. */
  signupUrl: string | null;
  /** How to sign up, in Italian, e.g. "In lista due drink inclusi"; null if none. */
  signupNote: string | null;
  /** Short Italian description, at most ~200 characters. */
  description: string;
  /** Main image URL (https:// only), or null. */
  imageUrl: string | null;
  /** Page that supports the certainty label (https:// only); null if there is none. */
  sourceUrl: string | null;
  /** Page that sells tickets, or null. A guest list goes in `signupUrl`. */
  ticketUrl: string | null;
  /** Instagram, Telegram and sites of the night, organiser or venue; empty if none. */
  links: EventLink[];
  /** Last admission, "HH:MM", e.g. "02:00"; null unless a source says. */
  lastEntry: string | null;
  /** Who runs the night when it isn't the venue, e.g. a collective; null if unknown. */
  organizer: string | null;
  certainty: Certainty;
  /** One short Italian sentence explaining the certainty label. */
  certaintyNote: string;
  details: EventDetails;
};

export type EventsResponse = {
  events: DanceEvent[];
};
