import type { DanceEvent } from "../../shared/event.js";
import { isSafeLink } from "../data/run.js";
import { certaintyLabel, whenLabel } from "./format.js";

// Values come from the server (later from the model). React escapes them as text; never
// use dangerouslySetInnerHTML with them.
export function EventCard({ event }: { event: DanceEvent }) {
  return (
    <li className="card">
      <p className="when">{whenLabel(event)}</p>
      <h2 className="name">{event.name}</h2>
      <p className="where">
        {event.venue} · {event.town}
      </p>
      <p className="description">{event.description}</p>
      <p className="meta">
        <span className="price">{event.price}</span>
        <span className="certainty">{certaintyLabel(event)}</span>
      </p>
      {isSafeLink(event.sourceUrl) && (
        <a
          className="source"
          href={event.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Fonte
        </a>
      )}
    </li>
  );
}
