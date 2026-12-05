import { useState } from "react";
import type { DanceEvent, EventsResponse } from "../shared/event.js";
import { ErrorBoundary } from "./error-boundary.js";
import { EventCard } from "./event-card.js";
import { resultMessage, sortForDisplay } from "./format.js";

export const ERROR_MESSAGE = "Qualcosa è andato storto. Riprova tra poco.";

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
      const response = await fetch("/api/events");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { events } = (await response.json()) as Partial<EventsResponse>;
      if (!Array.isArray(events)) throw new Error("Unexpected response shape");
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
