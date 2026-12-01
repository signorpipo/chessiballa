// The agent pipeline: our code reads the known pages, then Researcher -> Reviewer (which
// may send the Researcher back for a short follow-up round) -> Formatter. Our code fixes
// the order and the limits; inside each call Claude decides what to search and read.

import Anthropic from "@anthropic-ai/sdk";
import type { DanceEvent, EventsResponse } from "../shared/event.js";
import { DEFAULT_MODELS, type ModelId } from "./models.js";
import { readKnownPages } from "./pages.js";
import { withPlaces } from "./places.js";
import type { AgentRole, ProgressListener } from "./progress.js";
import {
  eventSchema,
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
  parseFindings,
  type Finding,
} from "./review.js";
import {
  AgentError,
  addUsage,
  emptyUsage,
  runAgent,
  type AgentRequest,
  type AgentResult,
  type Usage,
} from "./run-agent.js";
import { getTimeWindow, type TimeWindow } from "./time-window.js";

/** Review rounds in total; every round after the first is a follow-up research round. */
const MAX_REVIEW_ROUNDS = 2;

/**
 * No follow-up round starts after this time. The first real run took about 70 s for the
 * follow-up alone, then a review and the Formatter; Vercel stops a function at 300 s.
 */
const FOLLOW_UP_DEADLINE_MS = 120_000;

// Tool budgets per call (`max_uses`). The known pages are already in the first message,
// so reads are for following links and for pages our code could not read.
const FIRST_ROUND_SEARCHES = 4;
const FIRST_ROUND_FETCHES = 6;
const FOLLOW_UP_SEARCHES = 3;
const FOLLOW_UP_FETCHES = 5;
const REVIEWER_FETCHES = 3;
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
  /** Raw text and usage of each step, kept for tuning and for demo mode later. */
  transcript: TranscriptStep[];
  usage: Usage;
};

export type TranscriptStep = {
  step: string;
  model: ModelId;
  text: string;
  usage: Usage;
};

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
  /**
   * Soft cap: once the run has used this many tokens (input + output), no follow-up
   * round starts. It does not stop a call that is already running, and the Formatter
   * always runs. The hard budget guard comes with the server (cost guards).
   */
  tokenCap?: number;
  now?: Date;
  /** Overrides the default model of one or more agents. */
  models?: Partial<Record<AgentRole, ModelId>>;
  /** Steps of an earlier failed run: their answers are reused instead of paid again. */
  resume?: TranscriptStep[];
};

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
    const message = error instanceof Error ? error.message : String(error);
    throw new PipelineError(message, usage, transcript, error);
  }
}

async function runSteps(
  client: Anthropic,
  options: PipelineOptions,
  usage: Usage,
  transcript: TranscriptStep[],
): Promise<PipelineResult> {
  const { onProgress, tokenCap, now } = options;
  const models = { ...DEFAULT_MODELS, ...options.models };
  const startedAt = Date.now();
  const window = getTimeWindow(now);
  const timeValues = {
    now: window.now,
    windowStart: window.start,
    windowEnd: window.end,
    twoSections: window.twoSections,
  };

  /** Runs one agent call, or takes its answer from the run being resumed. */
  async function runStep(
    step: string,
    request: Omit<AgentRequest, "model">,
  ): Promise<AgentResult> {
    const saved = options.resume?.find((item) => item.step === step);
    if (saved) {
      transcript.push(saved);
      return saved;
    }
    const model = models[request.role];
    const result = await runAgent(client, { ...request, model }, onProgress);
    addUsage(usage, result.usage);
    transcript.push({ step, model, ...result });
    return result;
  }

  let followUp = "";
  let kept: Finding[] = [];
  let nextId = 1;

  for (let round = 1; round <= MAX_REVIEW_ROUNDS; round++) {
    // 1. Researcher
    const first = round === 1;
    const step = `researcher ${round}`;
    onProgress({ type: "stage", role: "researcher", round });
    const resumed = options.resume?.some((item) => item.step === step);
    const pages = first && !resumed ? await readKnownPages(onProgress) : "";
    const maxSearches = first ? FIRST_ROUND_SEARCHES : FOLLOW_UP_SEARCHES;
    const maxFetches = first ? FIRST_ROUND_FETCHES : FOLLOW_UP_FETCHES;
    const research = await runStep(step, {
      role: "researcher",
      system: researcherPrompt.system,
      user: withSources(
        fillTemplate(researcherPrompt.userTemplate, {
          ...timeValues,
          maxSearches,
          maxFetches,
          followUp,
        }),
        pages,
      ),
      tools: [webSearch(maxSearches), webFetch(maxFetches)],
      effort: "medium",
      maxTokens: 32_000,
    });
    const { findings, notes } = parseFindings(research.text, nextId);
    nextId += findings.length;
    for (const text of discardLines(research.text))
      onProgress({ type: "discard", role: "researcher", text });

    // 2. Reviewer: judges what earlier rounds kept plus the new findings.
    onProgress({ type: "stage", role: "reviewer", round });
    const candidates = [...kept, ...findings];
    const review = await runStep(`reviewer ${round}`, {
      role: "reviewer",
      system: reviewerPrompt.system,
      user: withSources(
        fillTemplate(reviewerPrompt.userTemplate, {
          ...timeValues,
          round,
          maxRounds: MAX_REVIEW_ROUNDS,
          findings: describeFindings(candidates),
          notes,
        }),
      ),
      tools: [webFetch(REVIEWER_FETCHES)],
      effort: "medium",
      maxTokens: 16_000,
    });

    const outcome = applyReview(review.text, candidates);
    kept = outcome.kept;
    for (const text of outcome.discarded)
      onProgress({ type: "discard", role: "reviewer", text });

    const overCap = tokenCap !== undefined && totalTokens(usage) >= tokenCap;
    const late = Date.now() - startedAt >= FOLLOW_UP_DEADLINE_MS;
    if (!outcome.followUp || round === MAX_REVIEW_ROUNDS || overCap || late)
      break;
    followUp = outcome.followUp;
    onProgress({ type: "follow_up", tasks: followUp });
  }

  // 3. Formatter: no tools, JSON that matches event-schema.json.
  onProgress({ type: "stage", role: "formatter", round: 1 });
  const formatted = await runStep("formatter", {
    role: "formatter",
    system: formatterPrompt.system,
    user: fillTemplate(formatterPrompt.userTemplate, {
      now: window.now,
      reviewerKept: describeKept(kept),
    }),
    tools: [],
    effort: "low",
    maxTokens: 32_000,
    jsonSchema: eventSchema,
  });

  const found = (JSON.parse(formatted.text) as EventsResponse).events;
  const events = withPlaces(found.map(keepSafeLinks), window.startDate);
  onProgress({ type: "done", events: events.length });
  return { window, events, transcript, usage };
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
    sourceUrl: safe(event.sourceUrl) ?? "",
    details: {
      ...event.details,
      images: event.details.images.filter((url) => safe(url)),
    },
  };
}
