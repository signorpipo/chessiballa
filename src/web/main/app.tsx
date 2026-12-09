import { useState } from "react";
import type { DanceEvent } from "../../shared/event.js";
import { loadRun } from "../data/run.js";
import { ErrorBoundary } from "./error-boundary.js";
import { EventCard } from "./event-card.js";
import { resultMessage, sortForDisplay } from "./format.js";

export const ERROR_MESSAGE = "Qualcosa è andato storto. Riprova tra poco.";
export const WAITING_MESSAGE =
  "Gli agenti stanno cercando, ci vuole un paio di minuti…";
export const FAILED_MESSAGE =
  "Stavolta la ricerca non è andata in porto. Riprova tra poco.";
export const DECLINED_MESSAGE = "Va bene, niente ricerca per ora.";
// Temporary, until the public release: the owner sees every paid run coming.
export const CONFIRM_MESSAGE =
  "Sto per fare una ricerca vera, che costa qualche centesimo. Procedo?";

export function App() {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [events, setEvents] = useState<DanceEvent[]>([]);
  const [searchCount, setSearchCount] = useState(0);

  async function loadEvents(): Promise<void> {
    setSearchCount((count) => count + 1);
    setLoading(true);
    setStatus("Cerco le serate…");
    setEvents([]);

    try {
      // The live log of a run going on comes with streaming (ELIA-38).
      const response = await loadRun({
        confirm: () => window.confirm(CONFIRM_MESSAGE),
        onRunning: () => setStatus(WAITING_MESSAGE),
      });
      if (response.status === "declined") {
        setStatus(DECLINED_MESSAGE);
        return;
      }
      if (response.status === "failed") {
        setStatus(FAILED_MESSAGE);
        return;
      }
      const events = response.run.events;
      setStatus(resultMessage(events));
      setEvents(sortForDisplay(events));
    } catch (error) {
      console.error(error);
      setStatus(ERROR_MESSAGE);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <h1 className="wordmark">
        <span>chessi</span>
        <b>balla</b>?
      </h1>

      <button
        id="search"
        type="button"
        disabled={loading}
        onClick={() => void loadEvents()}
      >
        Fammi vedere le serate
      </button>
      <p id="status" role="status" aria-live="polite">
        {status}
      </p>

      {/* A new key per search resets the boundary, so a failed render can be retried.
          The error goes to the status line, which screen readers announce. */}
      <ErrorBoundary
        key={searchCount}
        fallback={null}
        onError={() => setStatus(ERROR_MESSAGE)}
      >
        <ul id="events">
          {/* The index makes the key unique even if two events share an id. */}
          {events.map((event, index) => (
            <EventCard key={`${event.id}-${index}`} event={event} />
          ))}
        </ul>
      </ErrorBoundary>
    </main>
  );
}
