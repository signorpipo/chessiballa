// Stand-ins for the network and for Claude, so tests are free, fast and repeatable.

import Anthropic from "@anthropic-ai/sdk";
import dns from "node:dns/promises";
import { syncBuiltinESMExports } from "node:module";
import { mock } from "node:test";
import type { ReadPage } from "./checks.js";
import type { Finding } from "./review.js";
import { getTimeWindow } from "./time-window.js";

/** Tuesday 2026-12-01, 11:00 in Rome: the window ends on Sunday 2026-12-06. */
export const TUESDAY = new Date("2026-12-01T10:00:00Z");
export const TUESDAY_WINDOW = getTimeWindow(TUESDAY);

// Tests never reach the real network: without fakeNetwork, every attempt fails.
globalThis.fetch = async (input) => {
  throw new Error(`network blocked in tests: ${String(input)}`);
};
Object.assign(dns, {
  lookup: async (host: string) => {
    throw new Error(`network blocked in tests: ${host}`);
  },
});
syncBuiltinESMExports();

export function fakeNetwork(
  answer: (url: string) => Response | Promise<Response>,
  addressOf: (host: string) => string | Promise<string> = () => "93.184.216.34",
): string[] {
  const requested: string[] = [];
  mock.method(globalThis, "fetch", async (input: unknown) => {
    requested.push(String(input));
    return answer(String(input));
  });
  mock.method(dns, "lookup", async (host: string) => [
    { address: await addressOf(host), family: 4 },
  ]);
  syncBuiltinESMExports();
  return requested;
}

export function restoreNetwork(): void {
  mock.restoreAll();
  syncBuiltinESMExports();
}

export function html(body: string, type = "text/html"): Response {
  return new Response(body, { headers: { "content-type": type } });
}

export function redirect(location: string): Response {
  return new Response(null, { status: 302, headers: { location } });
}

export function finding(
  fields: Record<string, string>,
  id = 1,
  verdict: Finding["verdict"] = null,
): Finding {
  const lines = Object.entries({ place: "no", ...fields });
  const block = lines.map(([key, value]) => `${key}: ${value}`).join("\n");
  return { id, block, verdict };
}

export function page(text: string, more: Partial<ReadPage> = {}): ReadPage {
  return { url: "https://a.it/", text, opened: true, ...more };
}

export type FakeMessage = {
  content?: { type: string; text?: string }[];
  text?: string;
  stopReason?: string;
  usage?: Record<string, unknown>;
  events?: unknown[];
};

/**
 * A client that answers with the given messages in order (a string is a plain answer, an
 * Error is thrown) and keeps the requests it got.
 */
export function fakeClient(answers: (string | Error | FakeMessage)[]) {
  const queue = [...answers];
  const requests: {
    model: string;
    messages: { role: string; content: unknown }[];
    [key: string]: unknown;
  }[] = [];
  const stream = (request: (typeof requests)[number]) => {
    // A copy, since the caller goes on adding messages to the same list.
    requests.push({ ...request, messages: [...request.messages] });
    const next = queue.shift();
    if (next === undefined) throw new Error("call not planned by the test");
    if (next instanceof Error) throw next;
    const message = typeof next === "string" ? { text: next } : next;
    return {
      async *[Symbol.asyncIterator]() {
        yield* message.events ?? [];
      },
      finalMessage: async () => ({
        content: message.content ?? [
          { type: "text", text: message.text ?? "" },
        ],
        stop_reason: message.stopReason ?? "end_turn",
        usage: { input_tokens: 10, output_tokens: 5, ...message.usage },
      }),
    };
  };
  const client = { beta: { messages: { stream } } } as unknown as Anthropic;
  return { client, requests };
}
