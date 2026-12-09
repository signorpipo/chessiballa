// Renders the components to HTML strings with React's own server renderer, so no browser
// or extra test library is needed.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { App } from "./app.js";
import { ErrorBoundary } from "./error-boundary.js";
import { EventCard } from "./event-card.js";
import { sampleEvent, samplePlace } from "../data/test-helpers.js";

const renderCard = (event = sampleEvent()) =>
  renderToStaticMarkup(createElement(EventCard, { event }));

describe("EventCard", () => {
  it("shows the event and links its https source", () => {
    const html = renderCard();
    assert.match(html, /Velluto/);
    assert.match(html, /Magazzini Sud · Milano/);
    assert.match(html, /href="https:\/\/example.com\/velluto"/);
  });

  it("drops a source link that is not https", () => {
    const html = renderCard(sampleEvent({ sourceUrl: "javascript:alert(1)" }));
    assert.doesNotMatch(html, /<a /);
    assert.doesNotMatch(html, /javascript:/);
  });

  it("shows no source link for a card without a source", () => {
    const html = renderCard(sampleEvent({ sourceUrl: null }));
    assert.doesNotMatch(html, /<a /);
  });

  it("shows model text as text, never as HTML", () => {
    const html = renderCard(sampleEvent({ description: "<b>forte</b>" }));
    assert.match(html, /&lt;b&gt;forte&lt;\/b&gt;/);
  });

  it("shows opening hours for a place", () => {
    const html = renderCard(samplePlace({ openingHours: "Mar-sab 17-02" }));
    assert.match(html, /Mar-sab 17-02/);
  });
});

describe("ErrorBoundary", () => {
  it("switches to the fallback after a render error", () => {
    assert.deepEqual(ErrorBoundary.getDerivedStateFromError(), {
      failed: true,
    });
    const boundary = new ErrorBoundary({
      fallback: "errore",
      children: "schede",
    });
    assert.equal(boundary.render(), "schede");
    boundary.state = { failed: true };
    assert.equal(boundary.render(), "errore");
  });

  it("reports the error so the status line can announce it", (t) => {
    t.mock.method(console, "error", () => {});
    let reported = 0;
    const boundary = new ErrorBoundary({
      fallback: null,
      children: "schede",
      onError: () => reported++,
    });
    boundary.componentDidCatch(new Error("bad card"));
    assert.equal(reported, 1);
  });
});

describe("App", () => {
  it("starts with the wordmark, the button and no cards", () => {
    const html = renderToStaticMarkup(createElement(App));
    assert.match(html, /chessi/);
    assert.match(html, /Fammi vedere le serate/);
    assert.doesNotMatch(html, /class="card"/);
  });
});
