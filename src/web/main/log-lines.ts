// Turns the progress log into the lines of the live log and the replay: a technical line
// (the real action, in plain Italian) and now and then a playful phrase from phrases.json.
// Pure, so the page can recompute it each time the log grows.
import type { DanceEvent } from "../../shared/event.js";
import type {
  AgentRole,
  LoggedProgress,
  RunErrorCode,
} from "../../shared/progress.js";
import phrases from "./phrases.json" with { type: "json" };

export type LogLine = { ms: number; text: string; phrase?: string };

/** Phrase groups by key: "search", "discard.notGay", "error.timeout", "done.many"... */
const GROUPS: Record<string, readonly string[]> = {
  start: phrases.start,
  search: phrases.search,
  trouble: phrases.trouble,
  review: phrases.review,
  format: phrases.format,
  ...prefixed("discard", phrases.discard),
  ...prefixed("error", phrases.error),
  ...prefixed("done", phrases.done),
};

function prefixed(name: string, groups: Record<string, string[]>) {
  return Object.fromEntries(
    Object.entries(groups).map(([key, list]) => [`${name}.${key}`, list]),
  );
}

const STAGES: Record<AgentRole, { text: string; group: string }> = {
  researcher: { text: "Comincio la ricerca", group: "start" },
  reviewer: { text: "Passo alla selezione", group: "review" },
  formatter: { text: "Preparo le schede", group: "format" },
};

const ERROR_WORDS: Record<RunErrorCode, string> = {
  timeout: "tempo scaduto",
  rate_limited: "troppe richieste",
  overloaded: "servizio sovraccarico",
  unknown: "errore sconosciuto",
};

/** A phrase on about one fetch in this many (a run reads far more pages than it searches). */
const FETCHES_PER_PHRASE = 15;
const MAX_DISCARD_LENGTH = 90;

/**
 * `seed` identifies the run (its `startedAt`): it varies the phrases from run to run, yet
 * stays fixed while the log grows, so earlier lines never change.
 */
export function logLines(
  log: LoggedProgress[],
  events: DanceEvent[],
  seed: string,
): LogLine[] {
  const queues = new Map<string, string[]>();
  const take = (group: string): string | undefined => {
    let queue = queues.get(group);
    if (!queue) {
      queue = shuffle(GROUPS[group] ?? [], hash(group + seed));
      queues.set(group, queue);
    }
    return queue.shift();
  };

  const lines: LogLine[] = [];
  const add = (ms: number, text: string, phrase?: string) =>
    lines.push(phrase ? { ms, text, phrase } : { ms, text });
  let fetches = 0;

  for (const entry of log) {
    switch (entry.type) {
      case "stage": {
        const stage = STAGES[entry.role];
        add(entry.ms, stage.text, take(stage.group));
        break;
      }
      case "search":
        add(entry.ms, `Cerco «${entry.query}»`, take("search"));
        break;
      case "fetch": {
        fetches++;
        const host = hostOf(entry.url);
        add(
          entry.ms,
          host ? `Leggo il sito ${host}` : "Leggo un sito",
          fetches % FETCHES_PER_PHRASE === 0 ? take("search") : undefined,
        );
        break;
      }
      case "tool_error": {
        const host = hostOf(entry.target);
        add(
          entry.ms,
          host ? `Non riesco ad aprire ${host}` : "Una ricerca non è andata",
          take("trouble"),
        );
        break;
      }
      case "discard":
        add(
          entry.ms,
          shorten(entry.text.replace(/^Scartata /, "")),
          entry.reason ? take(`discard.${entry.reason}`) : undefined,
        );
        break;
      case "error":
        add(
          entry.ms,
          `La ricerca si è fermata (${ERROR_WORDS[entry.code]})` +
            (entry.retryable ? " — si può riprovare" : ""),
          take(`error.${entry.code}`),
        );
        break;
      case "done": {
        const dance = events.filter((event) => event.kind === "dance").length;
        add(
          entry.ms,
          foundText(dance),
          take(`done.${doneBucket(dance, events)}`),
        );
        break;
      }
      // fetch_done, search_done and other_tool add nothing the reader needs.
    }
  }
  return lines;
}

function foundText(count: number): string {
  if (count === 0) return "Nessuna serata";
  return count === 1 ? "Trovata 1 serata" : `Trovate ${count} serate`;
}

function doneBucket(dance: number, events: DanceEvent[]): string {
  if (dance >= 5) return "many";
  if (dance >= 2) return "few";
  if (dance === 1) return "one";
  return events.length === 0 ? "none" : "extrasOnly";
}

/** The hostname without "www.", or null when the text is not a URL. */
function hostOf(text: string): string | null {
  try {
    return new URL(text).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

/** Capitalised and cut at a word boundary, with an ellipsis, when too long. */
function shorten(text: string): string {
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  if (sentence.length <= MAX_DISCARD_LENGTH) return sentence;
  const cut = sentence.slice(0, MAX_DISCARD_LENGTH + 1);
  const end = cut.lastIndexOf(" ");
  return `${cut.slice(0, end > 0 ? end : MAX_DISCARD_LENGTH).replace(/[\s,;:.(]+$/, "")}…`;
}

/** FNV-1a: a 32-bit number from a string. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Fisher-Yates with mulberry32, a tiny seeded PRNG: same seed, same order. */
function shuffle(list: readonly string[], seed: number): string[] {
  const out = [...list];
  let state = seed;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
