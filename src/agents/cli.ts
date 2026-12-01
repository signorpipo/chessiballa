// Runs the pipeline from the terminal: `npm run pipeline`.
//   -- --model claude-haiku-5-5    model for the Researcher and the Reviewer
//   -- --resume runs/<file>.json   continue a failed run without paying its steps again
// Progress goes to stderr, the final events JSON to stdout, and the whole run
// (progress, raw agent output, events, usage) is saved under runs/ (git-ignored).

import Anthropic from "@anthropic-ai/sdk";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { isModelId } from "./models.js";
import type { ProgressEvent } from "./progress.js";
import {
  PipelineError,
  runPipeline,
  totalTokens,
  type TranscriptStep,
} from "./pipeline.js";
import type { Usage } from "./run-agent.js";

const startedAt = Date.now();
const log: (ProgressEvent & { ms: number })[] = [];

function describe(event: ProgressEvent): string {
  switch (event.type) {
    case "stage":
      return `\n== ${event.role}${event.round > 1 ? ` (round ${event.round})` : ""}`;
    case "search":
      return `  search  "${event.query}"`;
    case "search_done":
      return `          ${event.results} results`;
    case "fetch":
      return `  read    ${event.url}`;
    case "fetch_done":
      return `          ok${event.title ? `: ${event.title}` : ""}`;
    case "tool_error":
      return `  ERROR   ${event.tool} ${event.target}: ${event.errorCode}`;
    case "other_tool":
      return `  tool    ${event.name}`;
    case "discard":
      return `  skip    ${event.text}`;
    case "follow_up":
      return `\n-- reviewer asks for another round:\n${event.tasks}`;
    case "done":
      return `\n== done: ${event.events} events`;
  }
}

function onProgress(event: ProgressEvent): void {
  const ms = Date.now() - startedAt;
  log.push({ ...event, ms });
  console.error(`[${(ms / 1000).toFixed(0).padStart(3)}s] ${describe(event)}`);
}

if (!process.env.ANTHROPIC_API_KEY) {
  console.error(
    "ANTHROPIC_API_KEY is not set: add it to .env (see .env.example).",
  );
  process.exit(1);
}

const { values: args } = parseArgs({
  options: { model: { type: "string" }, resume: { type: "string" } },
});
const { model } = args;
if (model !== undefined && !isModelId(model)) {
  console.error(`Unknown model: ${model} (see src/agents/models.ts).`);
  process.exit(1);
}
const previous = args.resume
  ? (JSON.parse(readFileSync(args.resume, "utf8")) as {
      now: string;
      transcript: TranscriptStep[];
    })
  : null;
// A resumed run keeps the time window of the original one.
const now = previous ? new Date(previous.now) : new Date(startedAt);
if (Number.isNaN(now.getTime())) {
  console.error("This run was saved by an older version and can't be resumed.");
  process.exit(1);
}

/** Prints time, tokens and cost, and saves the run (also a failed one) under runs/. */
function finish(usage: Usage, details: Record<string, unknown>): void {
  const seconds = (Date.now() - startedAt) / 1000;
  console.error(
    `\nTime ${seconds.toFixed(0)} s | tokens ${totalTokens(usage)} ` +
      `(in ${usage.inputTokens}, cache write ${usage.cacheWriteTokens}, ` +
      `cache read ${usage.cacheReadTokens}, out ${usage.outputTokens}) | ` +
      `${usage.webSearches} searches, ${usage.webFetches} fetches | ~$${usage.costUsd.toFixed(2)}`,
  );
  mkdirSync("runs", { recursive: true });
  const file = `runs/${new Date(startedAt).toISOString().replace(/[:.]/g, "-")}.json`;
  const run = { now, ...details, usage, seconds, log };
  writeFileSync(file, JSON.stringify(run, null, 2));
  console.error(`Saved ${file}\n`);
}

const tokenCap = Number(process.env.RUN_TOKEN_CAP) || undefined;
try {
  const result = await runPipeline(new Anthropic(), {
    onProgress,
    tokenCap,
    now,
    resume: previous?.transcript,
    models: model && { researcher: model, reviewer: model },
  });
  finish(result.usage, result);
  console.log(JSON.stringify({ events: result.events }, null, 2));
} catch (error) {
  console.error(
    "\nRun failed:",
    error instanceof Error ? error.message : error,
  );
  if (error instanceof PipelineError) {
    finish(error.usage, { error: error.message, transcript: error.transcript });
  }
  process.exitCode = 1;
}
