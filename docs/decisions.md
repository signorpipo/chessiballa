# Decisions

Why the project is the way it is. CLAUDE.md holds the rules; this file holds the reasons and
the dates, so they are there when a decision needs revisiting. Newest first. Add an entry
when a choice is not obvious from the code.

## 2026-12-03: CI, repo settings and a Prettier hook

`npm run check` ran only when Claude remembered to. Now something runs it every time
(ELIA-27).

- **CI on GitHub Actions** (`.github/workflows/check.yml`): `npm run check` plus the
  production build, on PRs and pushes to `main`. Free on public repos. Node comes from
  `engines` in `package.json`, so CI and Vercel use the same major. CI reports, it does
  not gate deploys: a push to `main` reaches Vercel even when CI is red.
- **Ruleset on `main`** with one rule: the `check` status, pinned to the GitHub Actions
  app so no other app can satisfy it. The repo admin (the owner) can bypass it, otherwise
  every docs tweak would need a PR; so it is a brake on merging a red PR, not a lock.
  Rules against force pushes and deleting `main` were dropped: with the bypass they
  would never stop anyone.
- **Dependabot alerts on, Dependabot PRs off:** two runtime dependencies do not justify a
  stream of update PRs, but a known vulnerability on a public server should be visible.
  Secret scanning and push protection were already on.
- **Delete branches after merge**, so `elia-n-...` branches do not pile up.
- **Prettier hook** (PostToolUse on Edit/Write, `.claude/hooks/format-file.ts`): saves the
  "format check failed, run format, check again" round. Uses the Prettier API on the one
  file rather than `npx prettier`, which is slower to start. Skips files outside the
  project and those in `.gitignore` / `.prettierignore` (`runs/` stays untouched). The
  script is TypeScript run by plain `node` (Node 24 strips types natively): no build step
  and no `tsx` startup cost. That is why `tsconfig.json` allows `.ts` imports and sets
  `erasableSyntaxOnly` (no `enum` or `namespace`, which `node` cannot strip). It uses
  `import.meta.main`, so it needs Node 24.2 or later; `24.x` resolves to the latest 24 in
  CI and on Vercel.
- **Rejected: a hook that blocked commits mentioning the hidden debug switch.** It was
  built, then dropped in review. Once ELIA-11 implements the switch, its name is in the
  page code, which is public in the repo and in the browser; and it grants nothing a
  private window or cleared site data does not, since the budget cap is the real
  safety net. If a private way to force a real run is ever needed, it should be a secret
  token checked by the server (an env var), so the repo has nothing to hide.

## 2026-12-02: Project skills and an ask rule for paid runs

Looking back at the chats, three procedures kept coming back: real pipeline runs (estimate,
ask, run, then "what did it cost, what changed?"), taking an issue to Done, and saving a
session's decisions before closing it. They became skills in `.claude/skills/`
(`pipeline-run`, `finish-issue`, `wrap-session`). A skill loads only when used, while
`CLAUDE.md` sits in every request, so step-by-step procedures go in skills and rules stay
here.

- Comparing runs is mechanical, so a script does it (`npm run runs`) and the skill spends
  tokens only on judging the new and missing nights.
- "Ask before a paid run" was only a line in `CLAUDE.md`, which Claude can forget in a long
  session. `ask` permission rules in `.claude/settings.json` make the app ask, even in auto
  mode. Rules are per tool, so there is one set for Bash and one for PowerShell, covering
  `npm run pipeline` and `tsx ... agents/cli.ts` (either slash). They match the command
  text only: a command written some other way would slip past, so they are a safety net,
  not a lock. The prompt shows no cost either, so the skill still gives the estimate.
- Not made, for now: a `sources` skill (source work is mostly done until ELIA-22/23/24), a
  brand-voice skill (waits for the tagline, ELIA-15, and the design direction, ELIA-14),
  a UI-check skill (waits for ELIA-16).

## 2026-12-02: Model usage log

The owner works on Opus 5.5 at medium effort and wants to learn when a cheaper model or a
different effort would do. Long sessions get one row in `model-usage-log.md`, filled in from
the `explain-usage` skill. After about five rows we look at them together.

## 2026-12-01: Cheaper pipeline

The first real run cost about $1.46, too much for a button friends click for fun. So:

- Our code reads the known pages, follows the event links in their listings (Hot Dog, Main
  Club, The Beach) and the event pages the Researcher names. Plain HTTP costs no tokens.
  Listing events are kept only when their date, from schema.org or The Beach's guest list
  link, falls in the window.
- Checks that need no judgement (time window, proof of the date, duplicates, links) moved
  from the Reviewer to code (`checks.ts`). The Reviewer now answers with short verdicts.
- Fixed places and weekly nights live in code (`places.ts`, `weekly-nights.ts`) instead of
  being searched every run.
- Each agent has its own model. After a real run, Haiku 5.5 was good enough for all three.
- The second research round was dropped: in the real runs it found nothing new.
- A failed run can be resumed from its file in `runs/`, so a crash halfway does not mean
  paying for the first half twice.

## 2026-11-26: Stack and hosting

- The server uses Hono. It is small and runs the same locally and on Vercel.
- The page is plain HTML, CSS and TypeScript built with Vite. There is one screen, so a UI
  framework would only add weight.
- Hosting is Vercel Hobby: free, no card, a preview URL for every branch. Google Cloud Run was
  dropped because it needed prepayment and more setup. Hobby functions stop after 300 s,
  which is why runs aim for 1–3 minutes.

## 2026-11-26: Extras and sources

- Cruising clubs, gay saunas and queer bars are shown in their own section: friends asked
  for them, and they are part of a night out.
- The seed list of sources (`src/agents/prompts/known-sources.md`) came out of a research
  session on which sites can be read without a login. Instagram and Facebook cannot.

## 2026-11-25: Plain Claude API instead of the Agent SDK

Each agent is one Claude API call with the server-side `web_search` and `web_fetch` tools.
Inside a call Claude picks the searches and pages; our code decides the order of the agents
and the tool limits.

The Claude Agent SDK was the alternative. It runs a Claude Code subprocess (about 1 GiB of
RAM and one CPU per run) and brings file and shell tools we do not need. Server-side tools
keep our function light and cheap to host.

## 2026-11-25: Product scope

Agreed with the owner: gay male (or strongly gay-friendly) nights where people dance, in
Milan and the hinterland, from the click to Sunday. Uncertain events are shown with a
label rather than hidden: the owner would rather check a doubtful night than miss it.
