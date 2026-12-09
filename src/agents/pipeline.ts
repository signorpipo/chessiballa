// The agent pipeline: our code reads the known pages, then Researcher -> Reviewer ->
// Formatter, one call each. Our code fixes the order and the limits; inside a call Claude
// decides what to search and read. There was a second research round, asked by the
// Reviewer: in the real runs it took 45 s more and changed nothing.

import Anthropic, {
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
} from "@anthropic-ai/sdk";
import type { DanceEvent } from "../shared/event.js";
import type { RunErrorCode } from "../shared/progress.js";
import {
  buildCard,
  withUniqueIds,
  withWeekly,
  type CardText,
} from "./cards.js";
import {
  checkFindings,
  ownLinks,
  dropBrokenLinks,
  requireProof,
  urlsIn,
  windowProblem,
  type ReadPage,
} from "./checks.js";
import {
  DEFAULT_EFFORTS,
  DEFAULT_MODELS,
  type Effort,
  type ModelId,
} from "./models.js";
import { describePages, readEventPages, readKnownPages } from "./pages.js";
import { isUsualNight, withPlaces } from "./places.js";
import type { AgentRole, ProgressListener } from "./progress.js";
import {
  cardTextSchema,
  fillTemplate,
  formatterPrompt,
  knownSources,
  researcherPrompt,
  reviewerPrompt,
} from "./prompts.js";
import {
  applyReview,
  describeFindings,
  describeKept,
  discardLines,
  fieldsOf,
  parseFindings,
  setField,
  type Finding,
} from "./review.js";
import {
  AgentError,
  addUsage,
  emptyUsage,
  runAgent,
  type AgentRequest,
  type Usage,
} from "./run-agent.js";
import { sameName } from "./text.js";
import { getCycle, type TimeWindow } from "./time-window.js";
import { describeWeekly, weeklyNights } from "./weekly-nights.js";

// Tool budgets per call (`max_uses`). The known pages are already in the first message,
// so reads are for following links and for pages our code could not read.
const MAX_SEARCHES = 4;
const MAX_FETCHES = 6;
// Long pages are cut to this many tokens, which keeps the run cheap.
const MAX_PAGE_TOKENS = 6_000;

// Web tools are called directly, not from code the model writes ("dynamic filtering"):
// with few calls per run the filtering code cost more output and time than it saved.
const webSearch = (maxUses: number): Anthropic.Beta.BetaToolUnion => ({
  type: "web_search_20260209",
  name: "web_search",
  allowed_callers: ["direct"],
  max_uses: maxUses,
  user_location: { type: "approximate", city: "Milan", country: "IT" },
});
const webFetch = (maxUses: number): Anthropic.Beta.BetaToolUnion => ({
  type: "web_fetch_20260309",
  name: "web_fetch",
  allowed_callers: ["direct"],
  max_uses: maxUses,
  max_content_tokens: MAX_PAGE_TOKENS,
  // Event pages change every week, and cached copies turned out to be weeks old.
  use_cache: false,
});

export type PipelineResult = {
  window: TimeWindow;
  events: DanceEvent[];
  /**
   * Dated nights the agents found and kept. The cards also hold what our code adds
   * anyway (usual weekly nights, fixed places), so they cannot tell an empty run.
   */
  foundNights: number;
  /** Raw text and usage of each step, kept for tuning and for demo mode later. */
  transcript: TranscriptStep[];
  usage: Usage;
};

export type TranscriptStep = {
  step: string;
  model: ModelId;
  text: string;
  pages: ReadPage[];
  usage: Usage;
  /** Time since the run started. */
  elapsedMs: number;
};

/** The steps before an agent's first call, to run that agent again and what follows. */
export function stepsBefore(
  transcript: TranscriptStep[],
  role: AgentRole,
): TranscriptStep[] {
  const first = transcript.findIndex(({ step }) => step.startsWith(role));
  return first === -1 ? transcript : transcript.slice(0, first);
}

/** False for an empty run or one saved by an older version: nothing could be reused. */
export function canResume(transcript: TranscriptStep[] = []): boolean {
  return transcript.some(({ step }) => step === "researcher");
}

/** A failed run, with what it had done and spent until then. */
export class PipelineError extends Error {
  readonly usage: Usage;
  readonly transcript: PipelineResult["transcript"];
  constructor(
    message: string,
    usage: Usage,
    transcript: PipelineResult["transcript"],
    cause: unknown,
  ) {
    super(message, { cause });
    this.name = "PipelineError";
    this.usage = usage;
    this.transcript = transcript;
  }
}

export type PipelineOptions = {
  onProgress: ProgressListener;
  now?: Date;
  /** Overrides the default model of one or more agents. */
  models?: Partial<Record<AgentRole, ModelId>>;
  efforts?: Partial<Record<AgentRole, Effort>>;
  /** Steps of an earlier failed run: their answers are reused instead of paid again. */
  resume?: TranscriptStep[];
  /**
   * Tokens the run may use. Checked before each agent call: a call that starts under the
   * cap may end over it, so set it with some room.
   */
  tokenCap?: number;
  /** Stops the call in progress, e.g. before the server's time limit. */
  signal?: AbortSignal;
};

/** The run passed its token cap: it stops before the next agent call. */
export class TokenCapError extends Error {
  constructor(used: number, cap: number) {
    super(`token cap reached: ${used} of ${cap}`);
    this.name = "TokenCapError";
  }
}

export async function runPipeline(
  client: Anthropic,
  options: PipelineOptions,
): Promise<PipelineResult> {
  const usage = emptyUsage();
  const transcript: PipelineResult["transcript"] = [];
  try {
    return await runSteps(client, options, usage, transcript);
  } catch (error) {
    // The failed call's own tokens are on the AgentError; earlier calls are in usage.
    if (error instanceof AgentError) addUsage(usage, error.usage);
    options.onProgress({ type: "error", ...runErrorCode(error) });
    const message = error instanceof Error ? error.message : String(error);
    throw new PipelineError(message, usage, transcript, error);
  }
}

/** The public code of a failure; worth retrying when the API was slow or busy. */
export function runErrorCode(error: unknown): {
  code: RunErrorCode;
  retryable: boolean;
} {
  if (error instanceof APIConnectionTimeoutError)
    return { code: "timeout", retryable: true };
  // Our own time limit stopped it: trying again would stop the same way.
  // Stopped between two calls, the signal throws a plain DOMException instead.
  if (
    error instanceof APIUserAbortError ||
    (error instanceof DOMException &&
      (error.name === "TimeoutError" || error.name === "AbortError"))
  )
    return { code: "timeout", retryable: false };
  if (error instanceof APIError) {
    // Errors sent mid-stream have no HTTP status, only the type.
    if (error.status === 429 || error.type === "rate_limit_error")
      return { code: "rate_limited", retryable: true };
    if (error.status === 529 || error.type === "overloaded_error")
      return { code: "overloaded", retryable: true };
  }
  return { code: "unknown", retryable: false };
}

async function runSteps(
  client: Anthropic,
  options: PipelineOptions,
  usage: Usage,
  transcript: TranscriptStep[],
): Promise<PipelineResult> {
  const { onProgress, now } = options;
  const models = { ...DEFAULT_MODELS, ...options.models };
  const efforts = { ...DEFAULT_EFFORTS, ...options.efforts };
  const startedAt = Date.now();
  // The run serves the whole weekly cycle, so it searches up to the Sunday after it.
  const window = getCycle(now).searchWindow;
  const weekly = weeklyNights(window);
  const timeValues = {
    now: window.now,
    windowStart: window.start,
    windowEnd: window.end,
    weekly: describeWeekly(weekly) || "none",
  };

  /**
   * Runs one agent call and reads its answer, or takes the answer from the run being
   * resumed. An answer that can't be read is kept under another name, so a resumed run
   * asks again instead of failing on it.
   */
  async function runStep<T>(
    step: string,
    request: Omit<AgentRequest, "model" | "effort">,
    read: (text: string) => T,
    extraPages: ReadPage[] = [],
  ): Promise<{ value: T; pages: ReadPage[] }> {
    const saved = options.resume?.find((item) => item.step === step);
    if (saved) {
      transcript.push(saved);
      return { value: read(saved.text), pages: saved.pages };
    }
    const used = totalTokens(usage);
    if (options.tokenCap !== undefined && used >= options.tokenCap)
      throw new TokenCapError(used, options.tokenCap);
    options.signal?.throwIfAborted();
    const model = models[request.role];
    const effort = efforts[request.role];
    const result = await runAgent(
      client,
      { ...request, model, effort },
      onProgress,
      options.signal,
    );
    addUsage(usage, result.usage);
    const pages = [...extraPages, ...result.pages];
    const elapsedMs = Date.now() - startedAt;
    const entry = { step, model, ...result, pages, elapsedMs };
    try {
      const value = read(result.text);
      transcript.push(entry);
      return { value, pages };
    } catch (error) {
      transcript.push({ ...entry, step: `${step} (unusable)` });
      throw error;
    }
  }

  // 1. Researcher
  onProgress({ type: "stage", role: "researcher" });
  const isSaved = (step: string) =>
    options.resume?.some((item) => item.step === step);
  const known = isSaved("researcher")
    ? []
    : await readKnownPages(onProgress, window);
  const research = await runStep(
    "researcher",
    {
      role: "researcher",
      system: researcherPrompt.system,
      user: withSources(
        fillTemplate(researcherPrompt.userTemplate, {
          ...timeValues,
          maxSearches: MAX_SEARCHES,
          maxFetches: MAX_FETCHES,
        }),
        describePages(known),
      ),
      tools: [webSearch(MAX_SEARCHES), webFetch(MAX_FETCHES)],
      maxTokens: 32_000,
    },
    (text) => ({ ...parseFindings(text), discarded: discardLines(text) }),
    // Saved with the step, so a resumed run can still check the claims.
    known,
  );
  for (const text of research.value.discarded)
    onProgress({ type: "discard", role: "researcher", text });

  const findings = dropOutsideWindow(
    research.value.findings,
    window,
    true,
    onProgress,
  )
    .filter((finding) => {
      const fields = fieldsOf(finding.block);
      const usual = isUsualNight(fields);
      if (usual)
        onProgress({
          type: "discard",
          role: "reviewer",
          text: `Scartata ${fields.name}: è la serata solita del locale`,
          name: fields.name,
          reason: "usualNight",
        });
      return !usual;
    })
    .map((finding) => withOwnLinks(finding, research.pages));

  // 2. Reviewer
  onProgress({ type: "stage", role: "reviewer" });
  const eventPages = isSaved("reviewer")
    ? []
    : await readEventPages(findings, research.pages, onProgress);
  const review = await runStep(
    "reviewer",
    {
      role: "reviewer",
      system: reviewerPrompt.system,
      user: withSources(
        fillTemplate(reviewerPrompt.userTemplate, {
          ...timeValues,
          findings: describeFindings(
            findings,
            checkFindings(findings, [...research.pages, ...eventPages], window),
          ),
          notes: research.value.notes,
        }),
      ),
      tools: [],
      maxTokens: 16_000,
    },
    (text) => applyReview(text, findings),
    eventPages,
  );
  const { hidden, discarded } = review.value;
  const pages = [...research.pages, ...review.pages];
  // The Reviewer may have corrected a date, so the window is checked again.
  const kept = dropOutsideWindow(
    review.value.kept,
    window,
    false,
    onProgress,
  ).map((finding) => requireProof(finding, pages));
  for (const text of discarded)
    onProgress({ type: "discard", role: "reviewer", text });

  // 3. Formatter: writes the texts of the cards; the code fills everything else.
  onProgress({ type: "stage", role: "formatter" });
  let texts: CardText[] = [];
  if (kept.length > 0) {
    try {
      const formatted = await runStep(
        "formatter",
        {
          role: "formatter",
          system: formatterPrompt.system,
          user: fillTemplate(formatterPrompt.userTemplate, {
            findings: describeKept(kept),
          }),
          tools: [],
          maxTokens: 16_000,
          jsonSchema: cardTextSchema,
        },
        (text) => (JSON.parse(text) as { cards: CardText[] }).cards,
      );
      texts = formatted.value;
    } catch (error) {
      // The cards only lose their texts, so the run is still worth showing.
      if (error instanceof AgentError) addUsage(usage, error.usage);
      onProgress({
        type: "tool_error",
        role: "formatter",
        tool: "formatter",
        target: "card texts",
        errorCode: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const found = (
    await Promise.all(
      kept.map(async (finding) => {
        const text = texts.find(({ id }) => id === finding.id);
        const card = buildCard(finding, text, window, pages, weekly);
        const fields = fieldsOf(finding.block);
        if (!card) {
          onProgress({
            type: "discard",
            role: "formatter",
            text: `Scartata ${fields.name ?? "una serata"}: data non leggibile`,
          });
          return null;
        }
        const sources = urlsIn(fields.sources ?? "");
        const event = await dropBrokenLinks(card.event, sources);
        return { ...card, event: keepSafeLinks(event) };
      }),
    )
  ).filter((card) => card !== null);

  const isHidden = (name: string, date: string | null) => {
    const match = hidden.find(
      (item) =>
        sameName(item.name, name) && (item.date === null || item.date === date),
    );
    if (match)
      onProgress({
        type: "discard",
        role: "reviewer",
        text: `Tolto ${name}: ${match.reason}`,
      });
    return match !== undefined;
  };
  const nights = withWeekly(
    found,
    weekly.filter(({ date, event }) => !isHidden(event.name, date)),
  );
  const events = withUniqueIds(
    withPlaces(nights, window.startDate).filter(
      (event) => !event.isPlace || !isHidden(event.name, null),
    ),
  );
  onProgress({ type: "done", events: events.length });
  const foundNights = found.filter(({ event }) => !event.isPlace).length;
  return { window, events, foundNights, transcript, usage };
}

/** Adds the event's own page to its sources, when the pages read link to it. */
function withOwnLinks(finding: Finding, pages: ReadPage[]): Finding {
  const links = ownLinks(finding, pages);
  if (links.length === 0) return finding;
  const { sources = "" } = fieldsOf(finding.block);
  const all = [sources, ...links].filter(Boolean).join("\n");
  return { ...finding, block: setField(finding.block, "sources", all) };
}

function dropOutsideWindow(
  findings: Finding[],
  window: TimeWindow,
  beforeReview: boolean,
  onProgress: ProgressListener,
): Finding[] {
  return findings.filter((finding) => {
    const text = windowProblem(finding, window, beforeReview);
    if (text)
      onProgress({
        type: "discard",
        role: "reviewer",
        text,
        name: fieldsOf(finding.block).name ?? "evento",
        reason: "outsideWindow",
      });
    return !text;
  });
}

/**
 * The seed list goes in the user message: `web_fetch` refuses URLs that are only in the
 * system prompt (`url_not_in_prior_context`).
 */
function withSources(run: string, pages = ""): string {
  const pageBlock = pages && `\n\n# Pages read just now\n\n${pages}`;
  return `${knownSources}${pageBlock}\n\n# This run\n\n${run}`;
}

export function totalTokens(usage: Usage): number {
  return (
    usage.inputTokens +
    usage.cacheWriteTokens +
    usage.cacheReadTokens +
    usage.outputTokens
  );
}

/** Links must start with https://; anything else is dropped (the page checks too). */
function keepSafeLinks(event: DanceEvent): DanceEvent {
  const safe = (url: string | null) =>
    url && url.startsWith("https://") ? url : null;
  return {
    ...event,
    imageUrl: safe(event.imageUrl),
    ticketUrl: safe(event.ticketUrl),
    signupUrl: safe(event.signupUrl),
    sourceUrl: safe(event.sourceUrl),
    links: event.links.filter((link) => safe(link.url)),
    details: {
      ...event.details,
      images: event.details.images.filter((url) => safe(url)),
    },
  };
}
