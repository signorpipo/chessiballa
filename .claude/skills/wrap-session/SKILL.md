---
name: wrap-session
description: Close a long Chessiballa working session so the next one can pick up - move decisions made in chat into CLAUDE.md or docs/decisions.md, file follow-ups in Linear, commit only this session's files, and fill the model usage log. Use when the owner says they are stopping, asks to wrap up or save what was decided, or a session covered several tasks.
---

# Wrap up a session

A new session knows only what is in the repo and in Linear. Anything decided in this chat
and not written down is lost.

## 1. Decisions

List what was decided in this session (product rules, workflow, architecture, choices with
a reason) and check each against the docs:

- a rule Claude must follow: `CLAUDE.md`, in its section;
- the reason or the date behind a choice: a dated entry in `docs/decisions.md`, newest
  first;
- already written down: skip it.

Show the owner the list with where each item goes, then edit. Private things (the debug
switch, personal details) go only in `CLAUDE.local.md`.

## 2. Linear

Comment on the issues this session moved forward (what changed, what is left). File new
issues for follow-ups found along the way, in the Chessiballa project. No need to ask:
Claude manages Linear.

## 3. Git

Run `git status`. Separate the files this session changed from those changed by other
sessions, and propose a commit with only this session's files. Ask once: the owner's yes
covers commit and push, unless something is off (see "One yes covers the whole step" in
`CLAUDE.md`). Mention branches or PRs left open, and worktrees under
`.claude/worktrees/` that are no longer needed.

## 4. Model usage (long sessions only)

If the session covered several tasks (e.g. code + Linear + docs), remind the owner to run
`explain-usage`, then add one row to `docs/model-usage-log.md` with what it showed, which
model did which part, and whether the switches proposed (see "Model choice" in
`CLAUDE.md`) were right in hindsight. When the log has about five rows, read them
together and suggest changes to the switch signals.

## 5. Close

End with a short Italian summary: what is done, what is open and where it lives (branch,
PR, Linear issue), and where the next session should start.
