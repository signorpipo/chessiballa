// The whole pipeline, with a fake Claude and a fake network.

import {
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
} from "@anthropic-ai/sdk";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import {
  PipelineError,
  TokenCapError,
  canResume,
  runErrorCode,
  runPipeline,
  stepsBefore,
  type PipelineOptions,
} from "./pipeline.js";
import { AgentError, emptyUsage } from "./run-agent.js";
import { knownPageUrls } from "./pages.js";
import type { ProgressEvent } from "./progress.js";
import {
  fakeClient,
  fakeNetwork,
  html,
  restoreNetwork,
  TUESDAY,
} from "./test-helpers.js";

beforeEach(() => {
  fakeNetwork((url) =>
    html(
      url === "https://a.it/notte"
        ? '<title>Notte Blu</title><meta property="og:image" content="https://a.it/p.jpg"><p>Notte Blu, sabato 5 dicembre, gay party</p>'
        : "<p>niente</p>",
    ),
  );
});
afterEach(restoreNetwork);

const event = (
  name = "Notte Blu",
  { date = "2026-12-05", start = "23:30", venue = "Contatto Club" } = {},
) =>
  `EVENT\nname: ${name}\nkind: dance\nplace: no\nvenue: ${venue}\ndate: ${date}\nstart: ${start}\nend:\nsources:\nhttps://a.it/notte\nEND\n`;
const review = (
  kept = "[1] confirmed | Annunciata",
  { hide = "none", discarded = "none" } = {},
) => `KEPT\n${kept}\nDISCARDED\n${discarded}\nHIDE\n${hide}`;
const cards = JSON.stringify({
  cards: [
    {
      id: 1,
      description: "Ciao.",
      price: null,
      openingHours: null,
      ticketUrl: null,
      djs: [],
      performers: [],
      crowd: [],
      music: [],
      dressCode: null,
      notes: null,
    },
  ],
});

async function run(
  answers: Parameters<typeof fakeClient>[0],
  options: Partial<PipelineOptions> = {},
) {
  const { client, requests } = fakeClient(answers);
  const log: ProgressEvent[] = [];
  const result = await runPipeline(client, {
    onProgress: (item) => log.push(item),
    now: TUESDAY,
    ...options,
  });
  const find = (name: string) =>
    result.events.find((item) => item.name === name);
  const prompt = (index: number) =>
    String(requests[index]!.messages[0]!.content);
  return { ...result, requests, log, find, prompt };
}

test("a run goes from the pages to the cards", async () => {
  const { find, events, foundNights, log, prompt, requests, transcript } =
    await run([event(), review(), cards]);
  const night = find("Notte Blu")!;
  assert.equal(night.certainty, "confirmed");
  assert.equal(night.description, "Ciao.");
  assert.equal(night.startsAt, "2026-12-05T23:30");
  assert.equal(night.sourceUrl, "https://a.it/notte");
  // Its own edition replaces Contatto's weekly card; the other fixed cards stay.
  assert.ok(!find("Contatto"));
  assert.ok(find("One Way"));
  assert.ok(events.some((item) => item.isPlace));
  assert.equal(foundNights, 1);
  // The agents get the pages and the code's checks.
  assert.match(prompt(0), /# Pages read just now/);
  assert.match(prompt(1), /date near the name on https:\/\/a\.it\/notte/);
  assert.match(prompt(1), /its own page says: ".*gay party/);
  assert.deepEqual(
    transcript.map(({ step }) => step),
    ["researcher", "reviewer", "formatter"],
  );
  assert.equal(requests.length, 3);
  assert.deepEqual(log.at(-1), { type: "done", events: events.length });
});

test("a run made on Thursday covers the cycle, up to the Sunday after it", async () => {
  const thursday = new Date("2026-12-03T10:00:00Z");
  // Contatto's own edition on the second Saturday of the window.
  const night = event("Notte Blu", { date: "2026-12-12" });
  const { events, find, prompt, window } = await run([night, review(), cards], {
    now: thursday,
  });
  assert.equal(window.end, "Sunday 2026-12-13 23:59");
  assert.match(
    prompt(0),
    /Time window: Thursday 2026-12-03 11:00 to Sunday 2026-12-13 23:59/,
  );
  assert.equal(find("Notte Blu")!.startsAt, "2026-12-12T23:30");
  // The window holds two Saturdays: the weekly card stays only on the other one.
  const contatto = events.filter((item) => item.name === "Contatto");
  assert.deepEqual(
    contatto.map((item) => item.startsAt),
    ["2026-12-05T23:30"],
  );
});

test("a run that finds nothing still shows the fixed cards", async () => {
  const { events, foundNights, requests } = await run([
    "Scartata X: chiusa",
    review(""),
  ]);
  // No texts to write, so the Formatter isn't called.
  assert.equal(requests.length, 2);
  assert.ok(events.length > 0);
  // The cards are only what our code adds: the agents found nothing.
  assert.equal(foundNights, 0);
});

test("events out of the window never reach the Reviewer", async () => {
  const { prompt, log } = await run([
    event() + event("Vecchia", { date: "2026-11-20" }),
    review(),
    cards,
  ]);
  assert.doesNotMatch(prompt(1), /name: Vecchia/);
  const discard = log.find(
    (item) => item.type === "discard" && /Vecchia/.test(item.text),
  );
  assert.ok(discard?.type === "discard");
  assert.equal(discard.name, "Vecchia");
  assert.equal(discard.reason, "outsideWindow");
});

test("a confirmed night without proof is downgraded", async () => {
  const { find } = await run([
    event("Inventata", { venue: "Nowhere" }),
    review(),
    cards,
  ]);
  assert.equal(find("Inventata")!.certainty, "unverified");
});

test("the Reviewer can correct a date, and the window is checked again", async () => {
  const monday = event("Notte Blu", { date: "2026-12-07", start: "00:30" });
  const fixed = await run([
    monday,
    review("[1] unverified | x\ndate: 2026-12-06"),
    cards,
  ]);
  assert.match(fixed.prompt(1), /just after the window/);
  assert.equal(fixed.find("Notte Blu")!.startsAt, "2026-12-07T00:30");
  const left = await run([monday, review("[1] unverified | x")]);
  assert.ok(!left.find("Notte Blu"));
});

test("the Reviewer can hide fixed cards", async () => {
  const { find, log } = await run([
    event(),
    review(undefined, {
      hide: "One Way | 2026-12-05 | Chiuso per ferie\nDepot | all | Chiuso",
    }),
    cards,
  ]);
  assert.ok(!find("One Way"));
  assert.ok(!find("Depot"));
  assert.ok(
    log.some(
      (item) =>
        item.type === "discard" &&
        item.text === "Tolto One Way: Chiuso per ferie",
    ),
  );
});

for (const [why, answer] of [
  ["fails", new Error("limit")],
  ["answers badly", "{not json"],
] as const)
  test(`if the Formatter ${why}, the cards only lose their texts`, async () => {
    const { find, log } = await run([event(), review(), answer]);
    assert.equal(find("Notte Blu")!.description, "Notte Blu, Contatto Club.");
    assert.ok(
      log.some(
        (item) => item.type === "tool_error" && item.role === "formatter",
      ),
    );
  });

/** The error of a run that must fail. */
async function failure(
  answers: Parameters<typeof fakeClient>[0],
  log: ProgressEvent[] = [],
  options: Partial<PipelineOptions> = {},
) {
  try {
    await run(answers, { onProgress: (item) => log.push(item), ...options });
  } catch (error) {
    assert.ok(error instanceof PipelineError);
    return error;
  }
  return assert.fail("the run didn't fail");
}

test("a failed run logs one error line with a code and no message", async () => {
  const log: ProgressEvent[] = [];
  await failure(
    [
      event(),
      APIError.generate(429, undefined, "secret https://x.it", new Headers()),
    ],
    log,
  );
  const errors = log.filter((item) => item.type === "error");
  assert.deepEqual(errors, [
    { type: "error", code: "rate_limited", retryable: true },
  ]);
});

test("runErrorCode maps a failure to a public code", () => {
  const status = (code: number) =>
    APIError.generate(code, undefined, "x", new Headers());
  const cases: [unknown, ReturnType<typeof runErrorCode>][] = [
    [new APIConnectionTimeoutError(), { code: "timeout", retryable: true }],
    [new APIUserAbortError(), { code: "timeout", retryable: false }],
    [
      new DOMException("timed out", "TimeoutError"),
      { code: "timeout", retryable: false },
    ],
    [status(429), { code: "rate_limited", retryable: true }],
    [status(529), { code: "overloaded", retryable: true }],
    [status(500), { code: "unknown", retryable: false }],
    [new Error("boom"), { code: "unknown", retryable: false }],
    [
      new AgentError("cut off", emptyUsage()),
      { code: "unknown", retryable: false },
    ],
  ];
  for (const [error, expected] of cases)
    assert.deepEqual(runErrorCode(error), expected);
});

test("a run past its token cap stops before the next agent call", async () => {
  // Each fake call uses 15 tokens: the Researcher's call brings the run to the cap.
  const error = await failure([event()], [], { tokenCap: 15 });
  assert.ok(error.cause instanceof TokenCapError);
  assert.deepEqual(
    error.transcript.map(({ step }) => step),
    ["researcher"],
  );
  assert.equal(error.usage.inputTokens, 10);
});

test("an aborted run makes no further calls", async () => {
  const controller = new AbortController();
  controller.abort();
  const log: ProgressEvent[] = [];
  const error = await failure([], log, { signal: controller.signal });
  assert.deepEqual(error.transcript, []);
  // The public log says the time ran out, not "unknown error".
  assert.deepEqual(
    log.filter((item) => item.type === "error"),
    [{ type: "error", code: "timeout", retryable: false }],
  );
});

test("a failed run keeps what it did and spent", async () => {
  const error = await failure([event(), new Error("spend limit")]);
  assert.match(error.message, /spend limit/);
  assert.deepEqual(
    error.transcript.map(({ step }) => step),
    ["researcher"],
  );
  assert.equal(error.usage.inputTokens, 10);
});

test("a resumed run doesn't pay again for what was done", async () => {
  const error = await failure([event(), new Error("spend limit")]);
  const { requests, find } = await run([review(), cards], {
    resume: error.transcript,
  });
  assert.equal(requests.length, 2);
  assert.equal(find("Notte Blu")!.certainty, "confirmed");
});

test("a resumed run asks again for an answer it couldn't read", async () => {
  const error = await failure([event(), "boh"]);
  assert.deepEqual(
    error.transcript.map(({ step }) => step),
    ["researcher", "reviewer (unusable)"],
  );
  const { requests } = await run([review(), cards], {
    resume: error.transcript,
  });
  assert.equal(requests.length, 2);
});

test("each agent can have its own model", async () => {
  const { requests } = await run([event(), review(), cards], {
    models: { reviewer: "claude-sonnet-5-5" },
  });
  assert.deepEqual(
    requests.map(({ model }) => model),
    ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
  );
});

test("links that aren't https never reach the cards", async () => {
  const unsafe = event().replace("https://a.it/notte", "javascript:alert(1)");
  const { find } = await run([unsafe, review(), cards]);
  assert.equal(find("Notte Blu")!.sourceUrl, null);
});

test("cards with the same name and evening get different ids", async () => {
  const { events } = await run([
    event("Notte Blu (A)", { venue: "Depot" }) +
      event("Notte Blu (B)", { venue: "Altrove" }),
    review("[1] unverified | x\n[2] unverified | x"),
    cards,
  ]);
  assert.equal(new Set(events.map(({ id }) => id)).size, events.length);
});

test("the Reviewer has no web tools: our code reads the pages for it", async () => {
  const { requests } = await run([event(), review(), cards]);
  assert.deepEqual(
    requests.map(({ tools }) => (tools as unknown[]).length),
    [2, 0, 0],
  );
});

test("each agent can have its own effort", async () => {
  const effortOf = ({ output_config }: Record<string, unknown>) =>
    (output_config as { effort: string }).effort;
  const usual = await run([event(), review(), cards]);
  assert.deepEqual(usual.requests.map(effortOf), ["medium", "medium", "low"]);
  const other = await run([event(), review(), cards], {
    efforts: { researcher: "low" },
  });
  assert.deepEqual(other.requests.map(effortOf), ["low", "medium", "low"]);
});

test("stepsBefore keeps what came before an agent's call", async () => {
  const { transcript } = await run([event(), review(), cards]);
  const before = (role: Parameters<typeof stepsBefore>[1]) =>
    stepsBefore(transcript, role).map(({ step }) => step);
  assert.deepEqual(before("researcher"), []);
  assert.deepEqual(before("reviewer"), ["researcher"]);
  assert.deepEqual(before("formatter"), ["researcher", "reviewer"]);
});

test("a place's usual night never reaches the Reviewer", async () => {
  const { prompt, log } = await run([
    event() + event("Sabato Hot Dog", { venue: "Hot Dog Club Milano" }),
    review(),
    cards,
  ]);
  assert.doesNotMatch(prompt(1), /name: Sabato Hot Dog/);
  const discard = log.find(
    (item) => item.type === "discard" && /Sabato Hot Dog/.test(item.text),
  );
  assert.ok(discard?.type === "discard");
  assert.equal(discard.name, "Sabato Hot Dog");
  assert.equal(discard.reason, "usualNight");
});

test("only a run with the Researcher's answer can be resumed", async () => {
  const { transcript } = await run([event(), review(), cards]);
  assert.ok(canResume(transcript));
  assert.ok(!canResume([]));
  // Runs saved by an older version: nothing would be reused, so all would be paid again.
  assert.ok(
    !canResume(transcript.map((item) => ({ ...item, step: `${item.step} 1` }))),
  );
});

test("our code finds the page of an event that names only a list", async () => {
  const [known] = knownPageUrls();
  restoreNetwork();
  fakeNetwork((url) =>
    html(
      url === known
        ? '<a href="https://b.it/azzurra-2026-12-05">Azzurra Party</a> sab 5 dic'
        : url === "https://b.it/azzurra-2026-12-05"
          ? '<title>Azzurra Party</title><meta property="og:image" content="https://b.it/p.jpg"><p>Azzurra Party 5 dicembre, gay party</p>'
          : "<p>niente</p>",
    ),
  );
  const { find, prompt } = await run([
    event("Azzurra Party").replace("https://a.it/notte", known!),
    review(),
    cards,
  ]);
  assert.match(prompt(1), /its own page says: ".*gay party/);
  assert.equal(
    find("Azzurra Party")!.sourceUrl,
    "https://b.it/azzurra-2026-12-05",
  );
  // The fake poster isn't an image, so it's dropped as broken.
  assert.equal(find("Azzurra Party")!.imageUrl, null);
});
