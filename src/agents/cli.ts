// Runs the pipeline from the terminal: `npm run pipeline`.
//   -- --model claude-sonnet-5-5   model for the Researcher and the Reviewer
//   -- --reviewer-model <id>       model for the Reviewer only
//   -- --effort low|medium|high    how much the Researcher and the Reviewer think
//   -- --resume runs/<file>.json   continue a failed run without paying its steps again
//   -- --redo reviewer|formatter   with --resume: run again from that agent on
// Progress goes to stderr, the final events JSON to stdout, and the whole run
// (progress, raw agent output, events, usage) is saved under runs/ (git-ignored).

import Anthropic from "@anthropic-ai/sdk";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { isEffort, isModelId } from "./models.js";
import { progressRecorder, type ProgressEvent } from "./progress.js";
import {
  PipelineError,
  canResume,
  runPipeline,
  stepsBefore,
  totalTokens,
  type TranscriptStep,
} from "./pipeline.js";
import type { Usage } from "./run-agent.js";
import { RUNS_DIR } from "./run-report.js";
import { addSpend, createBlobStore } from "../server/run-store.js";

const startedAt = Date.now();
const { log, record } = progressRecorder(startedAt);

function describe(event: ProgressEvent): string {
  switch (event.type) {
    case "stage":
      return `\n== ${event.role}`;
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
    case "error":
      return `  ERROR   ${event.code}${event.retryable ? " (retryable)" : ""}`;
    case "done":
      return `\n== done: ${event.events} events`;
  }
}

function onProgress(event: ProgressEvent): void {
  const { ms } = record(event);
  console.error(`[${(ms / 1000).toFixed(0).padStart(3)}s] ${describe(event)}`);
}

if (!process.env.ANTHROPIC_API_KEY) {
  console.error(
    "ANTHROPIC_API_KEY is not set: add it to .env (see .env.example).",
  );
  process.exit(1);
}

const { values: args } = parseArgs({
  options: {
    model: { type: "string" },
    "reviewer-model": { type: "string" },
    effort: { type: "string" },
    resume: { type: "string" },
    redo: { type: "string" },
  },
});
const { model, effort, redo, "reviewer-model": reviewerModel } = args;

function refuse(message: string): never {
  console.error(message);
  process.exit(1);
}

if (model !== undefined && !isModelId(model))
  refuse(`Unknown model: ${model} (see src/agents/models.ts).`);
if (reviewerModel !== undefined && !isModelId(reviewerModel))
  refuse(`Unknown model: ${reviewerModel} (see src/agents/models.ts).`);
if (effort !== undefined && !isEffort(effort))
  refuse(`Unknown effort: ${effort} (low, medium or high).`);
if (redo !== undefined && redo !== "reviewer" && redo !== "formatter")
  refuse(`--redo takes reviewer or formatter, not ${redo}.`);
if (redo !== undefined && !args.resume) refuse("--redo needs --resume.");
const previous = args.resume
  ? (JSON.parse(readFileSync(args.resume, "utf8")) as {
      now: string;
      transcript: TranscriptStep[];
    })
  : null;
// A resumed run keeps the time window of the original one.
const now = previous ? new Date(previous.now) : new Date(startedAt);
if (
  previous &&
  (Number.isNaN(now.getTime()) || !canResume(previous.transcript))
)
  refuse(
    "Nothing to resume: the run failed at once, or an older version saved it.",
  );

/** Prints time, tokens and cost, and saves the run (also a failed one) under runs/. */
function finish(usage: Usage, details: Record<string, unknown>): void {
  const seconds = (Date.now() - startedAt) / 1000;
  console.error(
    `\nTime ${seconds.toFixed(0)} s | tokens ${totalTokens(usage)} ` +
      `(in ${usage.inputTokens}, cache write ${usage.cacheWriteTokens}, ` +
      `cache read ${usage.cacheReadTokens}, out ${usage.outputTokens}) | ` +
      `${usage.webSearches} searches, ${usage.webFetches} fetches | ~$${usage.costUsd.toFixed(2)}`,
  );
  mkdirSync(RUNS_DIR, { recursive: true });
  const file = `${RUNS_DIR}/${new Date(startedAt).toISOString().replace(/[:.]/g, "-")}.json`;
  const run = { now, ...details, usage, seconds, log };
  writeFileSync(file, JSON.stringify(run, null, 2));
  console.error(`Saved ${file}\n`);
}

/**
 * Adds the run's cost to the total the server's budget guard reads (Blob, spend.json), so
 * runs from the terminal count too.
 */
async function recordSpend(costUsd: number): Promise<void> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error("No BLOB_READ_WRITE_TOKEN: cost not added to the total.");
    return;
  }
  try {
    const spend = await addSpend(createBlobStore(), costUsd, new Date());
    console.error(
      `Total spent so far: $${spend.totalUsd.toFixed(2)} in ${spend.runs} runs`,
    );
  } catch (error) {
    console.error("Could not add the cost to the total:", error);
  }
}

try {
  const result = await runPipeline(new Anthropic(), {
    onProgress,
    now,
    resume:
      previous && redo
        ? stepsBefore(previous.transcript, redo)
        : previous?.transcript,
    models: {
      ...(model && { researcher: model, reviewer: model }),
      ...(reviewerModel && { reviewer: reviewerModel }),
    },
    efforts: effort && { researcher: effort, reviewer: effort },
  });
  finish(result.usage, result);
  await recordSpend(result.usage.costUsd);
  console.log(JSON.stringify({ events: result.events }, null, 2));
} catch (error) {
  console.error(
    "\nRun failed:",
    error instanceof Error ? error.message : error,
  );
  if (error instanceof PipelineError) {
    finish(error.usage, { error: error.message, transcript: error.transcript });
    await recordSpend(error.usage.costUsd);
  }
  process.exitCode = 1;
}
