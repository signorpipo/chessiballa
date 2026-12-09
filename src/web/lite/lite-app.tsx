// The lite page: the same nights as the main page, in a quiet light design. One button,
// the agents' log replayed in a few seconds, then the nights by day and the other places.
// Values from the server are shown as text by React; never use dangerouslySetInnerHTML.
import { useEffect, useState } from "react";
import type { LoggedProgress } from "../../shared/progress.js";
import type { RunResponse } from "../../shared/run.js";
import { loadRun } from "../data/run.js";
import {
  groupByDay,
  logLine,
  logSummary,
  resultText,
  sourceNote,
  splitByKind,
} from "./format.js";
import { EventRow } from "./event-row.js";

export const ERROR_TEXT = "Qualcosa è andato storto. Riprova tra poco.";
export const WAITING_TEXT =
  "Gli agenti stanno cercando, ci vuole un paio di minuti…";
export const FAILED_TEXT =
  "Stavolta la ricerca non è andata in porto. Riprova tra poco.";
export const DECLINED_TEXT = "Va bene, niente ricerca per ora.";
// Temporary, until the public release: the owner sees every paid run coming.
export const CONFIRM_TEXT =
  "Sto per fare una ricerca vera, che costa qualche centesimo. Procedo?";

/** The whole replay lasts about this long, whatever the length of the log. */
const REPLAY_MS = 4000;
/** Lines kept on screen while the log plays. */
const VISIBLE_LINES = 5;

type State =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "waiting" }
  | { phase: "error"; text: string }
  | { phase: "replay"; response: Ready; lines: string[]; shown: number }
  | { phase: "done"; response: Ready };

type Ready = Extract<RunResponse, { status: "ready" }>;

export function LiteApp() {
  const [state, setState] = useState<State>({ phase: "idle" });

  async function search(): Promise<void> {
    setState({ phase: "loading" });
    try {
      const response = await loadRun({
        confirm: () => window.confirm(CONFIRM_TEXT),
        onRunning: () => setState({ phase: "waiting" }),
      });
      if (response.status === "declined") {
        setState({ phase: "error", text: DECLINED_TEXT });
        return;
      }
      if (response.status === "failed") {
        setState({ phase: "error", text: FAILED_TEXT });
        return;
      }
      const lines = plainLines(response.run.log);
      setState(
        lines.length === 0 || prefersReducedMotion()
          ? { phase: "done", response }
          : { phase: "replay", response, lines, shown: 0 },
      );
    } catch (error) {
      console.error(error);
      setState({ phase: "error", text: ERROR_TEXT });
    }
  }

  // Shows one more log line per tick, then the results.
  const replaying = state.phase === "replay";
  const lineCount = replaying ? state.lines.length : 0;
  useEffect(() => {
    if (!replaying) return;
    const step = Math.min(300, Math.max(40, REPLAY_MS / lineCount));
    const timer = setInterval(() => {
      setState((current) => {
        if (current.phase !== "replay") return current;
        return current.shown >= current.lines.length
          ? { phase: "done", response: current.response }
          : { ...current, shown: current.shown + 1 };
      });
    }, step);
    return () => clearInterval(timer);
  }, [replaying, lineCount]);

  const busy =
    state.phase === "loading" ||
    state.phase === "waiting" ||
    state.phase === "replay";

  return (
    <main className="page">
      <header className="masthead">
        <h1 className="wordmark">
          <span className="wordmark-chessi">chessi</span>
          <span className="wordmark-balla">balla</span>?
        </h1>
        <p className="intro">Le serate gay di Milano, da adesso a domenica.</p>
        <button
          type="button"
          className="search"
          // aria-disabled, not disabled: a disabled button drops the keyboard focus.
          aria-disabled={busy}
          onClick={() => {
            if (!busy) void search();
          }}
        >
          {busy ? "Sto cercando…" : "Fammi vedere le serate"}
        </button>
      </header>

      {state.phase === "replay" && (
        <ol className="log-live" aria-hidden="true">
          {state.lines
            .slice(0, state.shown)
            .slice(-VISIBLE_LINES)
            .map((line, index) => (
              <li key={`${state.shown}-${index}`}>{line}</li>
            ))}
        </ol>
      )}

      <p className="status" role="status" aria-live="polite">
        {state.phase === "loading" && "Sto cercando…"}
        {state.phase === "waiting" && WAITING_TEXT}
        {state.phase === "error" && state.text}
        {state.phase === "done" && doneText(state.response)}
      </p>

      {state.phase === "done" && <Results response={state.response} />}
    </main>
  );
}

export function Results({ response }: { response: Ready }) {
  const { nights, places } = splitByKind(response.run.events);
  const note = sourceNote(response);
  const lines = plainLines(response.run.log);
  return (
    <>
      {note && <p className="note">{note}</p>}

      {groupByDay(nights).map((group) => (
        <section
          key={group.day || "unknown"}
          className="day"
          aria-labelledby={`day-${group.day || "unknown"}`}
        >
          <h2 id={`day-${group.day || "unknown"}`}>{group.label}</h2>
          <ul className="rows">
            {group.events.map((event, index) => (
              <EventRow key={`${event.id}-${index}`} event={event} />
            ))}
          </ul>
        </section>
      ))}

      {places.length > 0 && (
        <section className="day" aria-labelledby="places">
          <h2 id="places">Altri posti</h2>
          <p className="section-note">
            Bar, saune e cruising, aperti più sere.
          </p>
          <ul className="rows">
            {places.map((event, index) => (
              <EventRow key={`${event.id}-${index}`} event={event} />
            ))}
          </ul>
        </section>
      )}

      {lines.length > 0 && (
        <details className="log">
          <summary>
            Cosa hanno fatto gli agenti: {logSummary(response.run.log)}
          </summary>
          <ol>
            {lines.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ol>
        </details>
      )}
    </>
  );
}

function doneText(response: Ready): string {
  const { nights, places } = splitByKind(response.run.events);
  return resultText(nights.length, places.length);
}

function plainLines(log: LoggedProgress[]): string[] {
  return log.map(logLine).filter((line): line is string => line !== null);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
