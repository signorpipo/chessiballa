---
name: finish-issue
description: Take a Chessiballa Linear issue (ELIA-n) from "code written" to "Done" - tests, npm run check, the reviews the change needs, docs, commit, PR, merge and Linear - following the project's Definition of Done. Use when the owner says a feature or fix is ready, asks to wrap up, review and merge a branch, or close an issue.
---

# Finish an issue

The rules come from "Workflow" and "Stack and conventions" in `CLAUDE.md`; this is the
order to apply them in. Ask before every commit, push, PR and merge: one yes is not a yes
for the next step.

## 1. Know the issue

Find the issue from the branch name (`elia-<n>-...`) or ask. Read it on Linear: its
"Done when" is the spec the review checks against. Small changes go straight on `main`
(after asking): commit them as in step 6, but skip the push, PR and merge unless the
owner asks.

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

- always: `code-review-skill`, since the merge base with `main`;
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

## 7. Merge (only when the owner says so)

Merge, then update local `main`. Offer to delete the branch and to remove any worktree
the issue used.

## 8. Linear

Move the issue to Done and comment what changed (2–4 lines, with the PR link). File
follow-ups found along the way as new issues in the Chessiballa project.
