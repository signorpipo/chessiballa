import { Hono } from "hono";
import type { RunResponse } from "../shared/run.js";
import { buildSampleRun } from "./sample-run.js";
import { withinWindow } from "./within-window.js";

// All routes live under /api. In production Vercel serves the page itself as static files
// and sends only /api/* requests here; in development the Vite plugin does the same.
// The clock is a parameter so tests never use the real one.
export function createApp(clock: () => Date) {
  const app = new Hono().basePath("/api");

  app.get("/run", (c) => {
    const now = clock();
    const response = buildSampleRun(now);
    const body: RunResponse =
      response.status === "ready"
        ? {
            ...response,
            run: {
              ...response.run,
              events: withinWindow(response.run.events, now),
            },
          }
        : response;
    // The answer depends on the visitor's moment: a CDN must not keep it.
    c.header("Cache-Control", "no-store");
    return c.json(body);
  });

  return app;
}

export default createApp(() => new Date());
