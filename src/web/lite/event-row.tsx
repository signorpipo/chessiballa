// One night or place as a ruled row: time, name and place, a label when the date is not
// sure. Tapping it opens the details below, in place.
import { useId, useState } from "react";
import type { DanceEvent } from "../../shared/event.js";
import {
  certaintyBadge,
  detailRows,
  kindLabel,
  placeLine,
  rowLinks,
  timeOf,
} from "./format.js";

export function EventRow({
  event,
  open: startOpen = false,
}: {
  event: DanceEvent;
  open?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const panelId = useId();
  const badge = certaintyBadge(event);
  const time = event.isPlace ? null : timeOf(event.startsAt);
  const details = detailRows(event);
  const links = rowLinks(event);

  return (
    <li className="row" data-open={open}>
      <button
        type="button"
        className="row-head"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="row-time num">
          {event.isPlace ? kindLabel(event.kind) : (time ?? "—")}
        </span>
        <span className="row-main">
          <span className="row-name">{event.name}</span>
          <span className="row-place">{placeLine(event)}</span>
        </span>
        {badge && <span className="badge">{badge}</span>}
      </button>

      <div id={panelId} className="row-panel" hidden={!open}>
        {event.description && <p className="row-text">{event.description}</p>}
        {details.length > 0 && (
          <dl className="facts">
            {details.map((detail) => (
              <div key={detail.label}>
                <dt>{detail.label}</dt>
                <dd>{detail.text}</dd>
              </div>
            ))}
          </dl>
        )}
        {links.length > 0 && (
          <ul className="links">
            {links.map((link) => (
              <li key={link.url}>
                <a href={link.url} target="_blank" rel="noopener noreferrer">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
