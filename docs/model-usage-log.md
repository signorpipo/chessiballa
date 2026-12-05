# Model usage log

Where the tokens of long Claude Code sessions went, to decide whether some work should run on
a cheaper model (Sonnet or Haiku) or at a different effort. One row per long session, filled
in from the `explain-usage` skill. After about five rows, read them together and decide.

| Date       | Model / effort  | What the session did                                                                                     | Biggest token share                                                                                                                          | Could a cheaper model have done it?                                                                             |
| ---------- | --------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 2026-12-04 | Opus 5.5 medium | ELIA-33: research, ~25 Instagram views by hand, code, two-axis review, fixes, one paid run, PR and merge | Instructions re-read each turn 26%, commands (tests, git, scripts) 22%, built-in browser on Instagram/venue pages 21%; 2 review subagents 7% | Partly: the browser reading and the review subagents could run on Sonnet; code and judgement calls stay on Opus |

## Decisions

None yet.
