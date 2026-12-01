import assert from "node:assert/strict";
import { test } from "node:test";
import type { CardText } from "./cards.js";
import {
  cardTextSchema,
  fillTemplate,
  formatterPrompt,
  knownSources,
  researcherPrompt,
  reviewerPrompt,
} from "./prompts.js";

test("fillTemplate fills values and keeps optional parts only when needed", () => {
  const template =
    "Ora: {{now}}\n{{#if extra}}\nAltro: {{extra}}\n{{/if}}\nFine";
  assert.equal(
    fillTemplate(template, { now: "oggi", extra: "" }),
    "Ora: oggi\nFine",
  );
  assert.match(fillTemplate(template, { now: "x", extra: "y" }), /Altro: y/);
});

// With this, the pipeline tests also fail if it stops passing a value.
test("fillTemplate refuses a placeholder without a value", () => {
  for (const template of ["{{now}}", "{{#if now}}x{{/if}}"])
    assert.throws(() => fillTemplate(template, {}), /now/);
});

test("the prompts load", () => {
  for (const prompt of [researcherPrompt, reviewerPrompt, formatterPrompt]) {
    assert.ok(prompt.system.length > 500);
    assert.match(prompt.userTemplate, /\{\{\w+\}\}/);
  }
});

test("the seed list is ready for the prompt", () => {
  assert.match(knownSources, /## Sources that do not work/);
  assert.doesNotMatch(knownSources, / {2}/);
});

test("the Formatter's schema has the fields the cards read", () => {
  const expected: (keyof CardText)[] = [
    "id",
    "description",
    "price",
    "openingHours",
    "ticketUrl",
    "djs",
    "performers",
    "crowd",
    "music",
    "dressCode",
    "notes",
  ];
  const schema = cardTextSchema as {
    properties: {
      cards: { items: { properties: object; required: string[] } };
    };
  };
  const { properties, required } = schema.properties.cards.items;
  assert.deepEqual(Object.keys(properties).sort(), [...expected].sort());
  assert.deepEqual([...required].sort(), [...expected].sort());
});
