import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProgressEvent } from "./progress.js";
import { AgentError, runAgent, type AgentRequest } from "./run-agent.js";
import { fakeClient, type FakeMessage } from "./test-helpers.js";

const request: AgentRequest = {
  role: "researcher",
  model: "claude-haiku-5-5",
  system: "s",
  user: "u",
  tools: [],
  effort: "medium",
  maxTokens: 100,
};

async function run(answers: (string | FakeMessage)[], more = {}) {
  const { client, requests } = fakeClient(answers);
  const log: ProgressEvent[] = [];
  const result = await runAgent(client, { ...request, ...more }, (event) =>
    log.push(event),
  );
  return { result, requests, log };
}

/** Stream events of one tool call, with its input split in pieces. */
function toolCall(
  index: number,
  id: string,
  name: string,
  input: object,
  result: unknown,
): unknown[] {
  const json = JSON.stringify(input);
  const half = Math.floor(json.length / 2);
  const delta = (partial_json: string) => ({
    type: "content_block_delta",
    index,
    delta: { type: "input_json_delta", partial_json },
  });
  return [
    {
      type: "content_block_start",
      index,
      content_block: { type: "server_tool_use", id, name, input: {} },
    },
    delta(json.slice(0, half)),
    delta(json.slice(half)),
    { type: "content_block_stop", index },
    {
      type: "content_block_start",
      index: index + 1,
      content_block: {
        type: `${name}_tool_result`,
        tool_use_id: id,
        content: result,
      },
    },
  ];
}

test("tool calls become progress events and pages", async () => {
  const { result, log } = await run([
    {
      text: "fatto",
      events: [
        ...toolCall(0, "a", "web_search", { query: "serata gay" }, [
          { url: "https://s.it/", title: "Serata" },
        ]),
        ...toolCall(
          2,
          "b",
          "web_fetch",
          { url: "https://p.it/" },
          {
            type: "web_fetch_result",
            url: "https://p.it/",
            content: {
              title: "Pagina",
              source: { type: "text", data: "ciao" },
            },
          },
        ),
        ...toolCall(
          4,
          "c",
          "web_fetch",
          { url: "https://x.it/" },
          {
            type: "web_fetch_tool_result_error",
            error_code: "url_not_accessible",
          },
        ),
      ],
    },
  ]);
  const role = "researcher";
  assert.deepEqual(log, [
    { type: "search", role, query: "serata gay" },
    { type: "search_done", role, query: "serata gay", results: 1 },
    { type: "fetch", role, url: "https://p.it/" },
    { type: "fetch_done", role, url: "https://p.it/", title: "Pagina" },
    { type: "fetch", role, url: "https://x.it/" },
    {
      type: "tool_error",
      role,
      tool: "web_fetch",
      target: "https://x.it/",
      errorCode: "url_not_accessible",
    },
  ]);
  assert.deepEqual(result.pages, [
    { url: "https://s.it/", text: "Serata\nhttps://s.it/", opened: false },
    { url: "https://p.it/", text: "Pagina\nciao", opened: true },
  ]);
});

test("a paused turn is sent back, and its usage added up", async () => {
  const { result, requests } = await run([
    { text: "prima ", stopReason: "pause_turn" },
    "dopo",
  ]);
  assert.equal(result.text, "prima dopo");
  assert.equal(result.usage.inputTokens, 20);
  assert.deepEqual(
    requests[1]!.messages.map(({ role }) => role),
    ["user", "assistant"],
  );
});

test("text blocks join, with a new line where a tool was used", async () => {
  const { result } = await run([
    {
      content: [
        { type: "text", text: "a" },
        { type: "text", text: "b" },
        { type: "server_tool_use" },
        { type: "web_search_tool_result" },
        { type: "text", text: "c" },
      ],
    },
  ]);
  assert.equal(result.text, "ab\nc");
});

test("failed calls say why and how much they used", async () => {
  for (const [stopReason, message] of [
    ["refusal", /declined/],
    ["max_tokens", /cut off/],
  ] as const)
    await assert.rejects(run([{ text: "x", stopReason }]), (error) => {
      assert.ok(error instanceof AgentError);
      assert.match(error.message, message);
      assert.equal(error.usage.outputTokens, 5);
      return true;
    });
});

test("a turn that keeps pausing stops after a few resends", async () => {
  const paused = Array.from({ length: 10 }, () => ({
    text: "x",
    stopReason: "pause_turn",
  }));
  await assert.rejects(run(paused), /still paused/);
});

test("only models other than Haiku ask for a fallback", async () => {
  assert.equal((await run(["x"])).requests[0]!.fallbacks, undefined);
  const sonnet = await run(["x"], { model: "claude-sonnet-5-5" });
  assert.equal(sonnet.requests[0]!.fallbacks, "default");
});
