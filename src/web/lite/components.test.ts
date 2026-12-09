// Renders the lite page's components with React's server renderer: no browser needed.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { DanceEvent } from "../../shared/event.js";
import { sampleEvent, samplePlace, sampleRun } from "../data/test-helpers.js";
import { EventRow } from "./event-row.js";
import { LiteApp, Results } from "./lite-app.js";

const renderRow = (event: DanceEvent, open = false) =>
  renderToStaticMarkup(createElement(EventRow, { event, open }));

const renderResults = (events: DanceEvent[]) =>
  renderToStaticMarkup(
    createElement(Results, {
      response: {
        status: "ready",
        source: "cache",
        run: sampleRun({ events }),
      },
    }),
  );

describe("LiteApp", () => {
  it("starts with the wordmark and the button", () => {
    const html = renderToStaticMarkup(createElement(LiteApp));
    assert.match(html, /chessi/);
    assert.match(html, /Fammi vedere le serate/);
  });

  it("keeps the status region in the page before anything happens", () => {
    const html = renderToStaticMarkup(createElement(LiteApp));
    assert.match(html, /role="status"/);
    assert.doesNotMatch(html, /disabled=""/);
  });
});

describe("EventRow", () => {
  it("shows time, name and place, with the details closed", () => {
    const html = renderRow(sampleEvent());
    assert.match(html, /23:30/);
    assert.match(html, /Velluto/);
    assert.match(html, /Magazzini Sud, Milano/);
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /hidden=""/);
  });

  it("shows the kind of a place instead of a time", () => {
    assert.match(renderRow(samplePlace()), /Bar/);
  });

  it("opens on the description, facts and links", () => {
    const html = renderRow(sampleEvent(), true);
    assert.match(html, /aria-expanded="true"/);
    assert.match(html, /House e disco\./);
    assert.match(html, /Prezzo/);
    assert.match(html, /href="https:\/\/example.com\/velluto"/);
  });

  it("never links a javascript: address", () => {
    const html = renderRow(
      sampleEvent({ sourceUrl: "javascript:alert(1)" }),
      true,
    );
    assert.doesNotMatch(html, /javascript:/);
  });

  it("shows model text as text, never as HTML", () => {
    const html = renderRow(sampleEvent({ description: "<b>forte</b>" }), true);
    assert.match(html, /&lt;b&gt;forte&lt;\/b&gt;/);
  });
});

describe("Results", () => {
  it("groups nights by day and puts other places apart", () => {
    const html = renderResults([
      sampleEvent({ startsAt: "2026-12-12T23:30" }),
      samplePlace({ name: "Bar Uno" }),
    ]);
    assert.match(html, /Sabato 12 dicembre/);
    assert.match(html, /Altri posti/);
    assert.match(html, /Bar Uno/);
  });

  it("has no day sections and no other places when there is nothing", () => {
    const html = renderResults([]);
    assert.doesNotMatch(html, /class="day"/);
  });
});
