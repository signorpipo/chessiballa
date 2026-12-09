// Stand-in data for the page tests.
import type { DanceEvent } from "../../shared/event.js";
import type { RunResult } from "../../shared/run.js";

export function sampleRun(more: Partial<RunResult> = {}): RunResult {
  return {
    version: 1,
    startedAt: "2026-12-04T19:30",
    from: "2026-12-04",
    to: "2026-12-06",
    events: [sampleEvent()],
    log: [],
    seconds: 95,
    costUsd: 0.42,
    ...more,
  };
}

export function sampleEvent(more: Partial<DanceEvent> = {}): DanceEvent {
  return {
    id: "velluto-2026-12-04",
    kind: "dance",
    isPlace: false,
    openingHours: null,
    name: "Velluto",
    venue: "Magazzini Sud",
    address: null,
    town: "Milano",
    startsAt: "2026-12-04T23:30",
    endsAt: null,
    price: "15 €",
    cardNeeded: null,
    cardName: null,
    cardNote: null,
    signup: null,
    signupUrl: null,
    signupNote: null,
    description: "House e disco.",
    imageUrl: null,
    sourceUrl: "https://example.com/velluto",
    ticketUrl: null,
    links: [],
    lastEntry: null,
    organizer: null,
    certainty: "confirmed",
    certaintyNote: "Annunciata sul sito.",
    details: {
      images: [],
      djs: [],
      performers: [],
      crowd: [],
      music: [],
      dressCode: null,
      notes: null,
    },
    ...more,
  };
}

export function samplePlace(more: Partial<DanceEvent> = {}): DanceEvent {
  return sampleEvent({ id: "bar", isPlace: true, kind: "bar", ...more });
}
