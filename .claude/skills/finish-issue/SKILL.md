---
name: finish-issue
description: Take a Chessiballa Linear issue (ELIA-n) from "code written" to "Done" - tests, npm run check, the reviews the change needs, docs, commit, PR, merge and Linear - following the project's Definition of Done. Use when the owner says a feature or fix is ready, asks to wrap up, review and merge a branch, or close an issue.
---

# Finish an issue

The rules come from "Workflow" and "Stack and conventions" in `CLAUDE.md`; this is the
order to apply them in. Ask twice, and only twice: once before step 6 (the yes covers
commit, push and opening the PR) and once before step 7 (the yes covers merge, branch
deletion and Linear). Stop and ask anyway when something is off: checks or CI fail,
unexpected files or possible secrets in the diff, a conflict.

## Long session? Hand the mechanical steps to a subagent

Steps 1-5 and both questions to the owner always stay in this session: they need the
chat's context and judgement. If the session is long (several tasks, or a big feature on
Opus), steps 6-8 run in a Sonnet subagent instead (see "Model choice" in `CLAUDE.md`), so
the whole context is not resent on every git, `gh` and Linear call. For a short session
or a single commit on `main`, do them here: writing the brief would cost more.

- After the owner's yes to commit, start the subagent (`model: sonnet`) with: the issue
  (ELIA-n), the branch, the exact files to commit, the commit message, the points of the
  PR description, the owner's yes quoted, and "read `CLAUDE.md` and this skill, then do
  step 6". It reports the PR link and stops.
- The subagent may not have the app's PR tools, so bind the PR here: `get_status`, and
  `bind_pr` if it does not show the PR. Then tell the owner the CI result when the app
  reports it. After their yes to merge, send
  the same subagent (SendMessage, so it keeps its small context) "do steps 7 and 8",
  with any follow-ups to file.
- The subagent stops and reports, without fixing code, whenever this skill says to stop
  and ask: failed checks or CI, unexpected files, possible secrets, conflicts. Fixes come
  back to this session.
- Check its report (the PR, the Linear issue) before telling the owner it is done.

## 1. Know the issue

Find the issue from the branch name (`elia-<n>-...`) or ask. Read it on Linear: its
"Done when" is the spec the review checks against. Small changes go straight on `main`
(after asking): commit and push them as in step 6, with no PR or merge.

## 2. Tests

Every new feature or bug fix has tests in the same change, next to the code as
`<file>.test.ts`, with no real API, network or clock (`src/agents/test-helpers.ts`). A bug
fix starts from a test that failed before the fix.

## 3. Checks

`npm run check` (typecheck, lint, format check, tests) must pass. Fix failures before
any review.

## 4. Reviews

Run the ones the change needs, then show the owner the findings in Italian and ask which
to fix:

- always: Claude's own plain review of the diff since the merge base with `main`, against
  the issue's "Done when" (no review skill; `code-review-skill` only if the owner asks);
- server, secrets or user input: `security-review`;
- UI: `accessibility-engineering` (WCAG 2.2 AA), and look at the page at 375 px, then
  desktop, in the `dev` preview;
- cookies, storage, logging, analytics or any third-party resource: update the privacy
  notice with `privacy-policy`.

Run `npm run check` again after the fixes. The `verify` skill skips its own run at commit
time if nothing changed since.

## 5. Docs

- A rule changed: `CLAUDE.md`. A decision not obvious from the code: a dated entry in
  `docs/decisions.md`. Something users see: `README.md`.
- Public text (README, PR description, Linear) goes through `humanizer` or
  `avoid-ai-writing` unless it is a line or two.
- The debug switch from `CLAUDE.local.md` never appears in anything public.

## 6. Commit and PR (after asking)

- Commit only the files this task touched: other sessions may have changed others.
  Conventional Commits (`feat:`, `fix:`, ...).
- Push, then open the PR. The description says what changed and why, in plain English, and
  ends with `Fixes ELIA-<n>` so Linear links it.
- After opening it, the app tracks the PR and its CI: do not poll.

## 7. Merge (after asking, once CI has passed)

Merge, update local `main`, delete the branch and remove any worktree the issue used,
then go straight on to step 8.

## 8. Linear

Move the issue to Done and comment what changed (2–4 lines, with the PR link). File
follow-ups found along the way as new issues in the Chessiballa project.
