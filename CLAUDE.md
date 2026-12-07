# Chessiballa?

A small web app with one button: "show me the gay dance nights in Milan from now until
Sunday". Clicking it runs a multi-agent pipeline that searches the web, reviews the findings
and returns event cards for the page to display. It is a toy meant to show agents at work.

The project is also a learning playground for Claude Code: agents (Claude API with tools),
GitHub and Linear integration, and a full vibe-coding workflow. The owner is learning, so
favour standard, widely used conventions over clever or custom ones, and explain choices
briefly when they are not obvious. When a task touches something worth learning (a new
tool, pattern or trade-off), end the reply with one short "Da sapere" line; skip it
otherwise.

The reasons behind the rules below, with their dates, are in `docs/decisions.md`. Read it
before changing a rule; add an entry when we decide something not obvious from the code.
Decisions made in chat go into this file or `docs/decisions.md` in the same session:
otherwise the next session cannot know them.

## Language rules

- **Chat with the user:** Italian.
- **Website UI text:** Italian.
- **Everything else is English:** code, identifiers, comments, file and folder names,
  commit messages, branch names, PR descriptions, Linear issues, docs (including this file).
- **Human-facing prose should not read as AI-written.** For text people read (README and
  other public docs, website UI copy, PR descriptions, Linear issues, release notes), run
  the `avoid-ai-writing` or `humanizer` skill before finishing, unless the text is a line or
  two. Not needed for this file, code comments or commit messages.

## Name and brand

- **Brand name:** "Chessiballa?" — Italian chat-speak for "what's on for dancing?". The
  question mark is part of the brand: use it in the UI, page title, logo, images and README
  title.
- **Logo/wordmark:** one word, lowercase "b", with "chessi" and "balla" set in two different
  fonts or weights to make it pop and show where "balla" starts.
- **Tagline (UI):** to be decided (the old "le serate queer di Milano, questo weekend" no
  longer fits: the scope is gay male nights, not only the weekend).
- **Technical identifiers have no question mark and are lowercase:** repo, folder, package
  name, branches, env vars → `chessiballa`. In prose (docs, issues) write "Chessiballa".

## Product behaviour

- **Audience:** the owner and friends, on a real public deploy. No access code.
- **What counts as an event:** nights where people dance, gay male or strongly gay-friendly.
  Aperitivo + dancing and daytime parties count; drag shows without dancing do not.
  Weeknights count too. Nights only for queer women and mixed club privé are out.
- **Extras:** cruising clubs, gay saunas and queer bars are shown too,
  in a separate section, with what kind of night or place it is (the `kind` field).
- **Area:** Milan and the nearby hinterland (e.g. Sesto San Giovanni, Corsico), not other
  provinces; each event shows its town.
- **Time window:** from the click until the end of Sunday of the current week. On Saturday
  or Sunday it also covers the following week, shown as two sections ("this weekend is
  almost over" / "next week").
- **Sources:** free web search and page reads only. The Researcher starts from a seed list
  of known nights and readable sources (`src/agents/prompts/known-sources.md`) but must
  also look beyond it. Instagram and Facebook need a login, so the pipeline does not use
  them; Linktree pages, venue and organiser sites, ARCO club pages, Patroc, Xceed, ticket pages and public Telegram channels (`t.me/s/...`) work.
- **Event data:** name, venue, town, day and start time, price, one image if found, short
  Italian description, source link. Expanded view: more images, DJs, vibe tags (crowd,
  music, dress code) and other details. Everything is collected in the same run.
- **Links, last entry, organiser:** `links` lists Instagram, Telegram and site links of
  the night, organiser or venue (empty if none). Instagram needs a login, so code takes
  them from pages already read in the run (`links.ts`), keeping profile URLs only and only
  when the handle looks like the night, organiser or venue; fixed ones live in `places.ts`
  and `weekly-nights.ts`. The page shows them as plain links, never embeds.
  `lastEntry` ("HH:MM") and `organizer` (a collective or brand, never a private person)
  come only from what the night's page states. No Google Maps link: the page builds it
  from `address`.
- **Membership card:** many venues are members-only circoli (ARCO, ARCI, Arcigay, AICS,
  ACSI). Each card has `cardNeeded` (yes / no / unknown), `cardName` (null when the page
  only says "riservato ai soci") and `cardNote` (how to get it). The note comes from the
  table in `src/agents/membership-cards.ts`, checked on the official sites; the Researcher
  writes one only when the night's page says something unusual. "No" only when a source
  says entry is open to everyone: never guessed.
- **Guest list / sign-up:** some nights need your name on a list or an online sign-up
  first. Each card has `signup` (required / optional / no / unknown), `signupUrl` (the form
  or list page, never a chat or social link) and `signupNote`. The code reads it from the
  event's own page where it can (Hot Dog's "Per entrare" box) and keeps what is fixed per
  venue in `src/agents/signup.ts`, `weekly-nights.ts` and `places.ts`; otherwise the
  Researcher reports what the night's page says. "No" only when a source says there is no
  list. A ticket bought ahead is not a sign-up: `ticketUrl` is for tickets only.
- **Certainty label:** `confirmed` (announced for that date), `recurring` (usually on that
  day), `unverified` (weak evidence). Uncertain events are shown, never hidden
  (doubt about the date; a dance night with no sign that it is gay is dropped).
- **Sorting:** selectable; default by day, then start time. More sorts (recommended, most
  followed) to be explored later. No filters in v1.
- **Live progress:** stream the agents' real actions ("searching 'X'", "reading site Y",
  "discarding Z: drag show only"), with a short playful phrase now and then (phrases in
  `src/web/phrases.json`, each used once per run).
- **Shared weekly cache:** one saved run per week, shared by everyone, in Vercel Blob. The
  week (cycle) starts on Thursday at 00:00 Rome time; the first click of a cycle pays for
  the real run, later clicks replay it. The run searches from the click to the end of the
  Sunday after the cycle (about 11 days from a Thursday); the page shows each visitor only
  their time window and drops past events. Only completed runs are saved (zero events only
  if enough pages were read). A `PIPELINE_VERSION` in the cache key, bumped by hand when
  prompts or the event shape change, makes old runs unused. While a run is going, a marker
  in Blob makes later clicks wait and watch its progress instead of paying again.
- **Replay:** the saved progress log, sped up to 5-10 s in all, then the cards. Only the
  first click of a cycle shows the real pace.
- **Forcing a real run:** a hidden debug switch forces a real run even when the cache is
  full and shows what the cache holds. Its details live in `CLAUDE.local.md`
  (git-ignored) and must never appear in public docs. Forced runs still pass the cost
  guards.
- **Fallback:** when a run can't happen (error, guard tripped, Blob down), show the
  previous cycle's run labelled as past (with past events kept), else a synthetic sample
  run committed in the repo, labelled as an example: invented nights modelled on a real
  run, no real venue, DJ or organiser names, no source links, our own flyer-style images.
  The same sample is what `npm run dev` shows unless a real run is asked for.
- **No results:** a playful Italian message (e.g. "mi sa che stasera resti a casa").
- **Run limits:** keep runs short; a per-run token cap is tuned by testing.

## UI direction

- Mobile first (the link is shared on WhatsApp), then desktop.
- Dark, one bright accent, never violet. Legibility comes first: the button must be
  obvious and the list easy to scan (not decided yet: see `docs/decisions.md`,
  2026-12-07).
- The ordering of the nights is still being compared: by day (tabs), by type of night,
  or by hour (each night drawn as bars from start to end).
- Highly animated, since there is only one screen: the button expands into the live log,
  then breaks apart into the event cards; cards are born from a particle effect and expand
  in place with the same effect. Respect `prefers-reduced-motion`.
- Musical touches: visual (equalizer, BPM pulse); optional sound, off by default.

## Architecture

Status: the pipeline runs end to end from the CLI. On the server, `GET /api/run` serves
the invented sample run, filtered to the visitor's window; streaming, replay, the shared
cache, cost guards and the real cards are still to build.

```
[Web page] --click--> [server] --> agent pipeline (Claude API, server-side tools)
                                     0. Our code reads the known pages (plain HTTP, no tokens)
                                     1. Researcher: analyses them, web_search + web_fetch for the rest
                                     2. Reviewer (no tools): gay or not, duplicates, certainty
                                     3. Formatter: texts of the cards (JSON schema, no HTML); code fills the rest
                     <-- progress stream + events JSON ----
[Page renders cards from a fixed template]
```

- **Agent approach:** plain Claude API (`@anthropic-ai/sdk`) with the server-side
  `web_search` and `web_fetch` tools, not the Claude Agent SDK. Each role is one call with
  its own system prompt; inside a call Claude decides which searches to run and pages to
  read (agentic), while our code orchestrates the outer loop (workflow): order of roles,
  `max_uses` per tool, one research round.
- **Tokens are spent only on judgement.** Whatever code can do, code does: reading known
  pages and the event pages they or the Researcher link to (`pages.ts`; event pages from
  listings such as Hot Dog, Main Club and The Beach are kept only when their date, from
  schema.org or The Beach's guest list link, falls in the window; at most 30 per listing
  and 60 in all), fixed places (`places.ts`), weekly nights (`weekly-nights.ts`), checks on window, date proof,
  duplicates and links (`checks.ts`). The Reviewer answers with short verdicts that
  `review.ts` applies. Each agent has its own model (`models.ts`). A failed run can be
  resumed from its file in `runs/`.
- Handle `pause_turn` (resend to continue) and stream events so searches and fetched
  pages can be shown in the live log.
- The API key lives only on the server, never in the browser.
- Agents output **JSON, not HTML**. The frontend renders it with fixed React components,
  which insert values as text (never `dangerouslySetInnerHTML` or `innerHTML` with model
  output). Links must start with `https://`.
- Stream progress to the page so the user sees the agents work; record it (with timings)
  in the shared cache so later visitors get a replay.
- The cache in Blob holds only what could be public: progress log, events, cost. Raw pages
  and transcripts stay in local `runs/` files.

## Stack and conventions

- TypeScript in `strict` mode, ES modules, Node.js 24 (pinned as `24.x` in `package.json`
  so Vercel does not jump to a new major on its own).
- ESLint (`typescript-eslint`) for linting, Prettier for formatting. `npm run check` runs
  them with the typecheck and tests (see Commands).
- Naming: `camelCase` for variables and functions, `PascalCase` for types, classes and
  components, `UPPER_SNAKE_CASE` for constants and env vars, `kebab-case` for file names.
- **Tests:** every new feature or bug fix comes with its tests, in the same commit. They use
  Node's built-in runner (`node:test`, run through `tsx`), live next to the code as
  `<file>.test.ts`, and never call the API, the network or the real clock
  (`src/agents/test-helpers.ts` has the stand-ins). A bug fix starts from a test that fails.
- Keep it small: no extra dependencies, abstractions or config without a concrete need.
- **Server:** Hono. Routes live under `/api`.
- **Frontend (React since 2026-12-05):** React 19 with TypeScript (`.tsx`) and plain CSS,
  built with Vite (`@vitejs/plugin-react`). Chosen to make React animation libraries and
  component catalogues usable (React Three Fiber, Motion, React Bits); which animation
  libraries to add is decided in the animation experiments; until then, animations use
  CSS, the Web Animations API and canvas. Pure logic stays in `.ts` files with tests
  (e.g. `src/web/format.ts`). Fonts are self-hosted.
- **Hosting:** Vercel Hobby (free, no card), deployed from GitHub: every push to `main`
  updates https://chessiballa.vercel.app, every branch gets a preview URL. No Docker. Vercel
  builds the Vite page as static files and runs the Hono app as one Vercel Function.
  Hobby functions stop after **300 s**, so a pipeline run must finish well
  before that (target 1-3 minutes).
- **Local dev:** `npm run dev` starts Vite, which also runs the Hono app in the same process
  (`@hono/vite-dev-server`), so page and API share one localhost URL.

## Folder layout

```
api/        Vercel Function entry; re-exports the Hono app
src/
  agents/   agent definitions, prompts (prompts/) and the pipeline
  server/   Hono app, cost guards
  shared/   types shared by server and web (e.g. the Event shape)
  web/      page scripts and styles (Italian UI)
docs/       decisions.md (why things are this way), model-usage-log.md
runs/       saved pipeline runs (git-ignored: may hold scraped data)
index.html  page entry for Vite
public/     static files copied as-is (icons, fonts; sample/ holds the invented flyers)
scripts/    sample/: generators of the invented sample data (output in sample/data/)
.claude/    launch.json (the `dev` preview), settings.json (permission rules and hooks),
            hooks/ (hook scripts, see Tools), skills/ (project skills, see Tools)
.githooks/  git hooks (pre-commit: Prettier check on staged files)
.github/    workflows/check.yml (CI)
```

To check a UI change, start the `dev` preview (port 5173) in the built-in browser and look
at it at phone width (375 px) first, then desktop.

## Commands

- `npm run dev` – local dev server (page + API)
- `npm run pipeline` – one real pipeline run (costs money: always ask the owner first, with
  a rough cost estimate, even for `--redo`); `-- --model <id>` picks the
  Researcher's and Reviewer's model (`--reviewer-model` the Reviewer's only), `-- --effort
low` how much they think, `-- --resume runs/<file>.json` continues a failed run, and
  `--resume <file> --redo reviewer|formatter` runs a saved run again from that agent on
  (cheap way to compare). Follow the `pipeline-run` skill. `ask` rules in
  `.claude/settings.json` make the app ask too when the command (Bash or PowerShell)
  starts the pipeline the usual ways; they match command text, so they are a safety net,
  not a lock
- `npm run runs` – free: one line per saved run (events, cost, time, models);
  `-- latest` or `-- runs/<file>.json [--against <file>]` reports a run against an
  earlier one (new, gone and relabelled nights)
- `npm run sample` – free: rebuilds the invented sample nights, flyers, progress log and
  edge-case scenarios (`scripts/sample/build.mjs`); edit `catalog.mjs` and `details.mjs`
- `npm run build` – production build of the page (what Vercel runs)
- `npm test` – all tests (free: fake Claude and fake network)
- `npm run typecheck` – TypeScript check
- `npm run lint` – ESLint
- `npm run format` / `npm run format:check` – Prettier
- `npm run check` – typecheck, lint, format check and tests in one go (run before every
  commit; the `verify` skill does it by itself, except for docs-only or tests-only commits)

## Secrets and cost safety

- The Anthropic API key goes only in `.env` (git-ignored). `.env.example` lists the variables
  with no values. Never ask the user to paste the key in chat; they paste it into `.env`.
  `deny` rules in `.claude/settings.json` stop Claude from reading or editing `.env`;
  scripts that load it (`tsx --env-file=.env`) still work.
- The key belongs to a dedicated Anthropic Console workspace with a spend limit
  and prepaid credit with auto-reload off.
- The server enforces cost guards, configurable via env: total budget cap (computed from
  token usage in API responses), expiry date and a per-run token cap. When a guard trips,
  the page shows the fallback (see Product behaviour). Repeated clicks are absorbed by the
  shared weekly cache; if Blob fails (on Hobby it is blocked for 30 days when over quota)
  every click could pay, so the budget cap is the real safety net.
- The repo is public: never commit keys, tokens, `.env`, or personal data.

## Workflow

- **Linear:** workspace "Elia", team `ELIA`, project **Chessiballa**. Claude manages it
  without asking: creates issues for new work (and for follow-ups found along the way),
  moves them to In Progress when work starts and to Done when it is merged, and comments
  on them with what changed. PR descriptions say `Fixes ELIA-<n>` so Linear links them.
- **Done** means: tests written, the "Before merging" checks below passed, this file and
  `docs/decisions.md` updated if a rule or decision changed, Linear issue closed. The
  `finish-issue` skill walks through it in order.
- Git: Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`), small
  focused commits. **Always ask before committing**, even small changes, and commit only
  the files the task touched.
  - Small, quick changes (docs, minor config or tooling tweaks): commit on `main`, after asking.
  - Features and larger changes: one branch per Linear issue (e.g. `elia-12-agent-pipeline`),
    merged via PR with a merge commit, not squash, so every commit stays in `main`'s
    history. Then the branch can be deleted: its commits are not lost.
- **One yes covers the whole step.** The owner's yes to "commit?" (or a message that asks
  for a commit) also means push and, on an issue branch, opening its PR, with no second
  question. A yes to closing a PR means all its steps: merge, branch deletion, Linear. Stop and ask only when something
  is off: checks or CI fail, the diff has unexpected files or possible secrets, there is a
  conflict, or a change that should go through a PR would land straight on `main`.
- Otherwise do not push or open PRs unless the user asks. The GitHub repo is public:
  `signorpipo/chessiballa`.
- **Parallel sessions:** side work (design explorations, checks with another model) runs
  in its own session, often in a worktree under `.claude/worktrees/`. A worktree starts
  from `main`, so commit what the new session needs first. Its brief says what to read
  (this file first) and what "done" looks like; its results reach `main` only through a
  merge or PR. A worktree has no `.env` or `runs/` (git-ignored): to run the pipeline on
  its code, run `npx tsx --env-file=<main folder>/.env src/agents/cli.ts` inside it (Node
  opens the key file, Claude never reads it), then copy the run file to the main `runs/`.
- **CI:** GitHub Actions runs `npm run check` and `npm run build` on every PR and push to
  `main`. A ruleset on `main` requires that check; the owner can bypass it, so small
  changes still go straight to `main`. Merged branches are deleted on GitHub. CodeQL
  (GitHub's default setup) also scans every PR, push to `main` and once a week; its alerts
  are in the Security tab and do not block merging. The app's Auto-fix stays off: when
  a PR's CI ends, tell the owner the result and decide together what to fix.
- Before merging: `npm run check` must pass (locally and in CI); do Claude's own plain
  review of the change (the default way, no review skill: `code-review-skill` only when the
  owner asks for it), and
  `security-review` for anything touching the server, secrets or user input. For UI changes
  also run `accessibility-engineering` (WCAG 2.2 AA). If a change adds cookies, storage,
  logging, analytics or any third-party resource (fonts, CDNs, embeds), update the privacy
  notice with `privacy-policy`.
- **Model usage check:** the owner wants to learn when another model or effort would do
  (rules in "Model choice" below). At the end of a long session (several tasks,
  e.g. code + Linear + docs), use the `wrap-session` skill: it saves the chat's decisions
  and follow-ups, and reminds the owner to run the `explain-usage` skill, then add one
  row to `docs/model-usage-log.md` with what it showed, including which model did which
  part and whether the switches proposed were right in hindsight. After about five rows,
  review the log and suggest changes to the thresholds below.

## Model choice

Trial started 2026-12-05 (reasons in `docs/decisions.md`). The goal is to pay for Opus
only where it makes a difference.

- **Default: Sonnet, medium effort.** Sessions start on Sonnet. It covers discussion,
  questions, Linear, docs, routine commits and PRs, small edits, `npm run check` and
  reading run reports.
- **Switch signals.** On Sonnet, before starting each request, check this list; one is
  enough to propose Opus (on Opus there is nothing to check: never switch down
  mid-feature):
  1. a feature or change touching 3+ source files (tests not counted), or a new module;
  2. pipeline logic or agent prompts (`prompts/`, `review.ts`, `checks.ts`, `pages.ts`):
     mistakes there cost money on every run;
  3. a choice that is hard to undo (shapes in `shared/`, caching, how streaming works);
  4. security and cost: server, cost guards, user input, secrets;
  5. design direction or complex animation on the real page (`hallmark`, `impeccable`);
  6. a stubborn bug: the owner reports that a fix did not work, or a test fails for no
     clear reason. Mid-task it fires after two failed tries at the same thing on Sonnet:
     stop and propose the switch instead of insisting.
- **Stays on Sonnet** even when it is code: edits to 1-2 files where the change is clear,
  renames, one test, an entry in `weekly-nights.ts` or `places.ts`, lint and format fixes.
- **How to propose.** One line before reading files or writing code: model, effort,
  which signal, and "until the end of this feature". Saying nothing means the current
  model is fine; do not comment on the model at every message. On the owner's yes,
  change the session's model (or ask the owner to, from the model picker). Opus effort:
  medium; high only for signals 3 and 6. Opus at low effort is not used: such a task fits
  Sonnet.
- **Switch early and stay.** Changing model drops the prompt cache: the next message
  sends the whole chat again at full price. So switch at the start of a block of work,
  never back down mid-feature. When a feature is merged and the owner moves to other
  work, propose a new Sonnet session instead of going on in the Opus one.
  `wrap-session` stays in the session it closes: it needs that context.
- **Opus subagent instead of a switch.** When the chat stays light and only one piece is
  hard and fits in a short brief (e.g. "rewrite this function in `checks.ts`, these are
  the cases"), run it in an Opus subagent and review its diff, staying on Sonnet. If the
  brief would have to retell half the chat, switch instead. Heavy reading (many files,
  long web pages) can go to a cheaper subagent that returns only a summary.
- **Closing a feature in a subagent.** After a long session, the mechanical part of
  `finish-issue` (check, commit, push, PR, then merge, branch deletion and Linear) runs in
  a Sonnet subagent with a short brief, so the big context is not resent on every tool
  call. Judgement stays in the session: asking the owner, reviews, docs and decisions.
  Not worth it for a short session or a single commit on `main`. Details in the skill.
- **Subagent model and effort** (set them as written here, and tell the owner which):
  Opus subagent: medium effort, high for signals 3 and 6. Closing subagent: Sonnet,
  default effort. Heavy reading: Haiku or Sonnet, low effort.
- **The owner decides.** "Passa a Opus" or "resta su Sonnet" beats these rules. A
  declined proposal is not repeated for the same task, unless signal 6 fires.

## Tools available to Claude

- **Project skills** (`.claude/skills/`, in the repo): `pipeline-run` (any paid pipeline
  run, from estimate to report), `finish-issue` (from written code to Done),
  `wrap-session` (end of a long session), `verify` (`npm run check`; Claude Code runs it
  by itself before each commit that is not only docs or tests). They are public: nothing
  from `CLAUDE.local.md` goes in them.
- **Project hooks** (`.claude/settings.json`, scripts in `.claude/hooks/`, run with plain
  `node`): after every Edit/Write, Prettier formats the file. Hooks only see Claude's own
  tool calls, not the owner's terminal, and skip files outside the session's folder (a
  worktree session editing the main folder).
- **Git pre-commit hook** (`.githooks/pre-commit`, enabled by `npm install` through the
  `prepare` script): every commit, from any session or terminal, stops if a file being
  committed is not Prettier-formatted (checked as it is on disk, so stage the formatted
  version). The hook prints the fix; never skip it with `--no-verify`.
- **Skills:** `claude-api` (read before writing any Claude API code; do not rely on
  memory), `ponytail` (keep changes minimal), `code-review-skill` (only when the owner asks
  for it; by default Claude reviews on its own), `security-review`, `run`.
  UI: `hallmark` (new pages and design directions; named here, so it may also redesign
  existing ones) and `impeccable` (critique, polish, animation, hardening), plus the
  anti-slop principles of `design-taste-frontend` (not its company-site gate). Do not use
  `ui-ux-pro-max`.
  Compliance and discoverability: `accessibility-engineering` (WCAG 2.2 AA audit and fixes),
  `privacy-policy` (drafts the privacy notice; flags clauses that need legal review),
  `seo-geo` (search and AI-answer visibility; mainly before sharing the link, since the
  link spreads on WhatsApp and Open Graph tags matter more than ranking).
- **Compliance basics:** the site is about gay nights, so a visitor's data can reveal sexual
  orientation (a GDPR special category). No third-party trackers or analytics, self-host
  fonts and scripts instead of loading them from Google or CDNs. Event images are linked
  from their source, never copied or proxied (copyright), and load only in the expanded
  card or on tap (each one sends the visitor's IP to that site). Flyers and logos only:
  never crowd photos or recognisable people, since being at a gay night can reveal
  orientation. Reasons in `docs/decisions.md` (2026-12-05, shared cache).
- **MCP / CLI:** GitHub connector and `gh` CLI (logged in as `signorpipo`), Linear connector,
  Playwright and the built-in browser for checking the UI, Mobbin and Figma for references.
  Vercel connector: read-only use (deployments, build and runtime logs, docs search); ask
  before any other action, since it can also change env vars, domains and projects.

## Roadmap

Linear has the detailed status; this is the big picture.

1. Research: agent approach and readable event sources (done)
2. Setup: repo, tooling, this file (done)
3. Agent pipeline runnable from the CLI (done: ELIA-8, ELIA-25; now tuning cost and results)
4. Server + web UI (walking skeleton done: ELIA-20)
5. Polish: shared weekly cache, cost guards, fallback sample, design (deploy already works)
6. Free models check, last step (remind the owner when step 5 is nearly done): look up
   which providers offer free model APIs with daily, weekly or monthly quotas, so the
   agents' questions cost nothing, and whether any is good enough for the Researcher or
   Reviewer. For now the pipeline stays on the Claude API: the owner wants to try Claude
   first, and nothing is built for other providers until this step. Weigh what a switch
   costs: our pipeline relies on Anthropic's server-side `web_search` and `web_fetch`, so
   another provider needs its own search tool; and free tiers often train on the prompts
   they receive.

## Open questions

The tagline and the extra sorts, marked "to be decided" where they belong.
