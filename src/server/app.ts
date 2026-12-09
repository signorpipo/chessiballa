import Anthropic from "@anthropic-ai/sdk";
import { waitUntil } from "@vercel/functions";
import { Hono } from "hono";
import { addDays } from "../agents/dates.js";
import { runPipeline } from "../agents/pipeline.js";
import { getCycle } from "../agents/time-window.js";
import { isLockStale } from "../shared/cached-run.js";
import {
  PIPELINE_VERSION,
  type FallbackReason,
  type RunResponse,
  type RunResult,
} from "../shared/run.js";
import { guardProblem, readGuardConfig } from "./guards.js";
import { realRun, RUN_TIME_LIMIT_MS, type PipelineRunner } from "./real-run.js";
import { createBlobStore, type RunStore } from "./run-store.js";
import { buildSampleRun, withDoneCount } from "./sample-run.js";
import { withinWindow } from "./within-window.js";

/**
 * Temporary, until the public release: a real run starts only when the page sends the
 * owner's confirmation (docs/decisions.md 2026-12-09). Set to false to remove it.
 */
export const REQUIRE_CONFIRMATION = true;

export type AppOptions = {
  /** A parameter so tests never use the real clock. */
  clock: () => Date;
  /** The shared weekly cache; null when there is no Blob token. */
  store: RunStore | null;
  runPipeline: PipelineRunner;
  /** Read on every request, so Vercel env changes need no new code. */
  env: () => Record<string, string | undefined>;
  /** Keeps the function alive after the answer until the run is over. */
  waitUntil: (promise: Promise<unknown>) => void;
};

// All routes live under /api. In production Vercel serves the page itself as static files
// and sends only /api/* requests here; in development the Vite plugin does the same.
//
// GET never spends: the saved run, a run going on, "needs confirmation", or a fallback.
// POST with the confirmation starts a real run when GET would have asked for it, answers
// "running" at once, and the page asks GET again every few seconds.
export function createApp(options: AppOptions) {
  const { clock, store } = options;
  const app = new Hono().basePath("/api");

  /** The visitor's own window, with the replay's last line counting what they get. */
  function forVisitor(run: RunResult, now: Date): RunResult {
    const events = withinWindow(run.events, now);
    return { ...run, events, log: withDoneCount(run.log, events.length) };
  }

  /** Last cycle's run (all its nights, labelled as past by the page), else the sample. */
  async function fallback(
    now: Date,
    reason: FallbackReason,
    storeUp: boolean,
  ): Promise<RunResponse> {
    if (store && storeUp) {
      try {
        const lastCycle = addDays(getCycle(now).id, -7);
        const previous = await store.getRun(PIPELINE_VERSION, lastCycle);
        if (previous)
          return {
            status: "ready",
            source: "previous",
            fallbackReason: reason,
            run: previous.run,
          };
      } catch (error) {
        console.error("cache not available", error);
      }
    }
    const sample = buildSampleRun(now);
    if (sample.status !== "ready") return sample;
    return {
      status: "ready",
      source: "sample",
      fallbackReason: reason,
      run: forVisitor(sample.run, now),
    };
  }

  async function answer(now: Date, start: boolean): Promise<RunResponse> {
    // No Blob, no real run: without it there is no spend total and no lock.
    if (!store) return fallback(now, "error", false);
    const cycleId = getCycle(now).id;
    const env = options.env();
    try {
      const saved = await store.getRun(PIPELINE_VERSION, cycleId);
      if (saved)
        return {
          status: "ready",
          source: "cache",
          run: forVisitor(saved.run, now),
        };
      const lock = await store.getLock(PIPELINE_VERSION, cycleId);
      if (lock && !isLockStale(lock, now))
        return { status: "running", startedAt: lock.startedAt, log: lock.log };
      const spend = await store.getSpend();
      const problem = env.ANTHROPIC_API_KEY
        ? guardProblem(readGuardConfig(env), spend?.totalUsd ?? 0, now)
        : "error";
      if (problem) return fallback(now, problem, true);
    } catch (error) {
      // A store error or a corrupt file: the cache is not available.
      console.error("cache not available", error);
      return fallback(now, "error", false);
    }

    if (!start) return { status: "needsConfirmation" };

    const config = readGuardConfig(env)!;
    const lockStartedAt = now.toISOString();
    try {
      await store.putLock(PIPELINE_VERSION, cycleId, {
        startedAt: lockStartedAt,
        log: [],
      });
    } catch (error) {
      console.error("lock not written, run not started", error);
      return fallback(now, "error", false);
    }
    options.waitUntil(
      realRun({
        store,
        runPipeline: options.runPipeline,
        clock,
        cycleId,
        lockStartedAt,
        tokenCap: config.runTokenCap,
        signal: AbortSignal.timeout(RUN_TIME_LIMIT_MS),
      }),
    );
    return { status: "running", startedAt: lockStartedAt, log: [] };
  }

  app.get("/run", async (c) => {
    const body = await answer(clock(), false);
    // The answer depends on the visitor's moment: a CDN must not keep it.
    c.header("Cache-Control", "no-store");
    return c.json(body);
  });

  app.post("/run", async (c) => {
    // JSON only: a form on another site cannot send it without the browser asking first.
    if (!c.req.header("content-type")?.startsWith("application/json"))
      return c.json({ error: "JSON body expected" }, 415);
    const body: unknown = await c.req.json().catch(() => null);
    const confirmed =
      typeof body === "object" &&
      body !== null &&
      (body as { confirm?: unknown }).confirm === true;
    const start = confirmed || !REQUIRE_CONFIRMATION;
    c.header("Cache-Control", "no-store");
    return c.json(await answer(clock(), start));
  });

  return app;
}

export default createApp({
  clock: () => new Date(),
  // The SDK reads BLOB_READ_WRITE_TOKEN by itself; without it there is no cache.
  store: process.env.BLOB_READ_WRITE_TOKEN ? createBlobStore() : null,
  // The key is read here, on the server only (ANTHROPIC_API_KEY).
  runPipeline: (options) => runPipeline(new Anthropic(), options),
  env: () => process.env,
  waitUntil,
});
