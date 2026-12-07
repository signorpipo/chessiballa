// Keeps the events a visitor should see at their moment: the same rule the pipeline uses
// (isInWindow), applied to finished cards.

import { addDays, isInWindow, NIGHT_END_HOUR } from "../agents/dates.js";
import { getTimeWindow } from "../agents/time-window.js";
import type { DanceEvent } from "../shared/event.js";

export function withinWindow(events: DanceEvent[], now: Date): DanceEvent[] {
  const window = getTimeWindow(now);
  return events.filter((event) => {
    if (event.isPlace) return true;
    const day = event.startsAt.slice(0, 10);
    const hour = event.startsAt.includes("T")
      ? Number(event.startsAt.slice(11, 13))
      : null;
    // A night starting at 00:30 belongs to the evening before.
    const afterMidnight = hour !== null && hour < NIGHT_END_HOUR;
    const evening = afterMidnight ? addDays(day, -1) : day;
    return isInWindow(
      evening,
      { startsAt: event.startsAt, endsAt: event.endsAt, afterMidnight },
      window,
    );
  });
}
