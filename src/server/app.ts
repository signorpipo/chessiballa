import { Hono } from "hono";
import type { RunResponse } from "../shared/run.js";
import { buildSampleRun, withDoneCount } from "./sample-run.js";
import { withinWindow } from "./within-window.js";

// All routes live under /api. In production Vercel serves the page itself as static files
// and sends only /api/* requests here; in development the Vite plugin does the same.
// The clock is a parameter so tests never use the real one.
export function createApp(clock: () => Date) {
  const app = new Hono().basePath("/api");

  app.get("/run", (c) => {
    const now = clock();
    const response = buildSampleRun(now);
    let body: RunResponse = response;
    if (response.status === "ready") {
      const events = withinWindow(response.run.events, now);
      // The replay's last line must count what this visitor gets.
      const log = withDoneCount(response.run.log, events.length);
      body = { ...response, run: { ...response.run, events, log } };
    }
    // The answer depends on the visitor's moment: a CDN must not keep it.
    c.header("Cache-Control", "no-store");
    return c.json(body);
  });

  return app;
}

export default createApp(() => new Date());
