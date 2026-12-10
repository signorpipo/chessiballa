# Decisions

Why the project is the way it is. CLAUDE.md holds the rules; this file holds the reasons and
the dates, so they are there when a decision needs revisiting. Newest first. Add an entry
when a choice is not obvious from the code.

## 2026-12-09: How the server runs, saves and guards a real run (ELIA-10)

- **The run outlives the request.** The Vercel docs say a disconnected browser aborts
  `request.signal`, and work left after the answer can be cut off. `waitUntil` from
  `@vercel/functions` keeps the invocation alive until the run's promise settles, within
  the same `maxDuration` (300 s, set in `vercel.json`). Outside Vercel it does nothing and
  Node simply keeps running the promise. The run aborts its API call at 270 s, so saving,
  the spend total and releasing the lock still fit.
- **GET never spends, POST starts.** GET answers with the saved run, a run going on, a
  fallback, or "needs confirmation". POST with `{ confirm: true }` writes the lock, starts
  the run in `waitUntil` and answers "running" at once; the page asks GET every 3 s. The
  first visitor and the ones who arrive later follow the same path, and streaming
  (ELIA-38) can replace the polling later. POST accepts only a JSON body, so a form on
  another site cannot trigger it without a CORS preflight. The confirmation is built here
  rather than in ELIA-49: without it the first `npm run dev` with a Blob token would pay.
  `REQUIRE_CONFIRMATION` in `app.ts` removes it at the release.
- **No Blob, no real run.** Without Blob there is no spend total and no lock, so every
  click could pay. A store error or a corrupt file shows the sample and starts nothing.
- **Spend total in Blob (`spend.json`), from every place:** the server adds each run's
  cost (failed runs too), and so does `npm run pipeline` when the token is set. Read, add,
  write: two runs ending together can lose one addition, which is accepted.
- **Token cap checked before each agent call.** The pipeline had no way to stop inside a
  call, and a check between calls is enough to stop a runaway run before the next step.
  It counts cache reads too: real runs used 360-480k tokens, almost all in the
  Researcher, so the suggested cap is 800k. A call cut by the time limit loses its own
  token count; the Console spend limit covers that gap.
- **`pagesRead` is the number of `fetch_done` lines in the log:** our code and
  `web_fetch` both write one.
- **"Empty run" means no night found by the agents, not no cards.** Our code always adds
  the fixed places and the usual weekly nights, so a run that found nothing still had
  about 20 cards and the empty-run rule could never apply. The pipeline now returns
  `foundNights` (dated nights the agents found and kept) and `isSavable` uses it.
- **The previous cycle is shown whole,** not cut to the visitor's window: the page labels
  it as last week's, and cutting would leave almost nothing.
- **Blob operations:** the lock is rewritten at most every 5 s during a run, and the page
  polls only while a run is going on.
- **The prompt files go with the function** (`includeFiles` in `vercel.json`): they are
  read at runtime with `readFileSync`, which the function bundler does not follow.
- **Set up on Vercel and checked on the preview (2026-12-10).** Fluid Compute is on: the
  300 s limit on Hobby needs it, otherwise it is 60 s and a run is killed before it can
  save or record its spend. `ANTHROPIC_API_KEY` and the three guards are Sensitive, for
  Production and Preview. A variable set only for Production is invisible to branch
  previews, and env changes reach only new deployments. The first run from the server cost
  $0.22 in 160 s, and the next click got it from the cache.

## 2026-12-09: Fresh first run, and the confirmation is enforced by the server

- **The first real run is a new paid run,** not one loaded from a local `runs/` file. No seed
  script: what the cache holds then comes only from runs the app made itself.
- **The temporary "real run?" confirmation lives on the server.** Without a confirmation the
  server answers "needs confirmation" and starts nothing; the page asks and calls again with
  the confirmation. A dialog only in the browser would not stop a direct call to the API. It
  sits behind one flag, so removing it at the release is one line.
- **Idea parked:** also look at the next two months for big events, as a separate search with
  its own, slower cache (ELIA-50). Not decided; it would change the run shape and the cost
  guards, so it waits until the weekly cache works end to end.

## 2026-12-09: How the cache store reads and writes Blob

Checked in the Vercel docs before writing `run-store.ts` (ELIA-37). Blob serves files from a
CDN with a default max-age of 30 days, and the lock is rewritten while a run goes on, so a
plain read could return an old copy for a long time. The store therefore reads with
`get(..., { useCache: false })`, which goes to origin storage, and writes with
`allowOverwrite: true` and the shortest max-age (60 s). The store is public: it holds only
data that could be public. The Blob token is Sensitive on Vercel for Production and Preview
(Vercel does not offer Sensitive for Development; local dev uses `.env`).

## 2026-12-09: One shared cache for production, previews and local dev

A run costs about $0.20 and the cache means one per week, so about $1 a month. That is
cheap enough that local dev and branch previews can use the real run too, instead of the
invented sample. What matters is that testing never makes a second paid run in the same
week:

- **Same Blob store everywhere.** Locally the token goes in `.env`; on Vercel the variable
  must be enabled for the Preview environment (Production, Preview and Development are
  separate). Whoever clicks first in a cycle pays, from any of the three places.
- **The key is cycle + `PIPELINE_VERSION` only.** No commit, deploy ID, branch or
  environment in it, otherwise every push would lose the week's run. A test checks this.
- **Prompt or shape changes bump the version in their branch.** The branch's runs go under
  the new key and the public site keeps the old one. After the merge the site finds the run
  already made while testing.
- **Risk accepted:** a local run with half-written code lands in the public cache. The
  "only completed runs" rule and the version bump are the guard. A separate `dev/` prefix
  would be safer but pays twice a week; revisit if it ever bites.
- **The spend cap must count local runs too,** or the real budget is higher than the
  server thinks.
- **Temporary confirmation before every real run** ("I'm about to do a real run, go
  ahead?"), in dev and online, so the owner sees if it asks more often than expected.
  Remove it at the public release.
- The invented sample stays as the last fallback, not as what `npm run dev` shows.

## 2026-12-09: A second version of the site, /lite, separate from the main page (ELIA-46)

The owner wants two versions of the site for the same users: the main page, which will
become the animated one, and a light, minimal one that is still pleasant to use and is
the first place to see the data working. The two must be free to look nothing alike. So
they are two Vite pages (`index.html` and `lite/index.html`), not one page with a toggle:

- A toggle would put both versions in one bundle and one component tree. Once the main
  page loads animation libraries, the lite version would download them too, and the two
  would end up sharing state and components. A link between the pages gives the same
  switch with the code kept apart.
- They share only `src/web/data/` (fetching and checking `/api/run`, `isSafeLink`) and
  `src/shared/`. Components, CSS and display logic (labels, grouping, log lines) belong to
  each page. A `no-restricted-imports` rule in `eslint.config.js` stops either page from
  importing the other, and `data/` from importing either, so the split does not wear away
  one shortcut at a time.
- `parseRunResponse` now checks the whole answer (source, window, cost, log), not only the
  events. A test runs the real server and parses its answer, so the two cannot drift.
- The name was first `check`, a debug view of every field. The owner did not want a debug
  page but a real, simpler site, so it became `lite`, designed with Hallmark (theme
  Refract: warm white, pool-blue accent, nights as timetable rows). It uses system fonts
  until a font is self-hosted, shows no images yet, replays the log in about 4 seconds
  (at once with reduced motion) and says when the nights are the invented example or last
  week's.
- It is deployed with the rest: a few KB of static files, no extra function. It is not
  linked from the main page and has `noindex` for now. Hobby has no password protection
  for production, and the data is what the site already shows anyone.
- Vite runs as `appType: "mpa"`: with the default "spa", a page path without its final
  slash silently showed the main page in dev. Now it is a 404 there; the address is
  `/lite/`.

Older entries name `src/web/log-lines.ts` and `src/web/phrases.json`: they now live in
`src/web/main/`.

## 2026-12-09: Sample data next to the server, contact sheets out of public/ (ELIA-45)

The invented nights, their log and the edge-case scenarios moved from
`scripts/sample/data/` to `src/server/sample-data/`: the server serves them, so they
belong with its code rather than in a scripts folder. This updates the 2026-12-07 entry on
the sample run; `npm run sample` writes to the new folder, so rebuilding still updates the
served data with no copy step.

The two contact sheets of the flyers (`flyers.html`, `gallery.html`) moved from
`public/sample/` to `scripts/sample/preview/`. Vite publishes everything in `public/`, so
they were online on every deploy. In `npm run dev` they open at
`/scripts/sample/preview/flyers.html`; the SVGs stay in `public/sample/`, since the sample
cards use them.

`dates.ts` and `time-window.ts` stay in `src/agents/` even though the server imports
them: `shared/` is for what the page also reads, and the server will import the pipeline
anyway once it runs real searches.

## 2026-12-08: A slimmer CLAUDE.md, each rule in one place (ELIA-44)

CLAUDE.md had grown to about 28 KB. It is read on every turn: the cost is mostly cache
reads, so small, but every extra line weakens the others, and details copied from the code
drift from it. Rules repeated in CLAUDE.md and in the skills had started to drift too.

- Each rule lives in one place. CLAUDE.md holds rules, skills hold procedures and point to
  CLAUDE.md sections instead of copying them, as decided on 2026-12-02. The review list
  before a merge lives only in `finish-issue`; the model usage log only in `wrap-session`.
- Product rules stay in CLAUDE.md (they come up in chat, see 2026-12-03 on path-scoped
  rules), but implementation details already in the code are gone from it: which file
  handles links, cards and sign-ups, the Hot Dog box, the listing caps. `src/shared/event.ts`
  documents each field.
- The Sonnet/Opus trial is unchanged, only shorter. It is judged after about five rows of
  the usage log, not earlier.
- Not done yet: removing user-level skills and plugins that overlap (two prose rewriters,
  several design and review skills). They load in every session and compete to be picked;
  uninstalling them would beat writing rules against them.

## 2026-12-07: Claude API now, free model APIs evaluated at the end

The owner wants to try Claude first, so every agent keeps calling the Claude API and
nothing is built for other providers yet. Trying services with a free API tier (so the
agents' questions cost nothing) is the last roadmap step, to start once the polish step is
nearly done. Two things to weigh then: our pipeline uses Anthropic's server-side
`web_search` and `web_fetch`, so another provider needs its own search tool; and free tiers
often train on the prompts they receive.

## 2026-12-07: Live log lines: a technical line and now and then a phrase (ELIA-43)

`src/web/log-lines.ts` turns the progress log into the lines the page shows. Each line
has the real action in plain Italian; some also get a playful phrase from
`src/web/phrases.json`. A phrase is used at most once per run: when its group runs out,
only the technical line is left, so jokes don't repeat. Phrases are picked by a shuffle
seeded from the group name and the run's start time (`startedAt`), not `Math.random`, so
another run gets another order, a replay shows the same phrases, and the lines of a
partial log are the first lines of the full one (a live run recomputes them as the log
grows). A run reads far more pages than it searches, so every fetch gets a technical
line but only about one in 15 gets a phrase.
The final line counts `dance` events only, as the main list does.

## 2026-12-07: `/api/run` serves the sample, cut to the visitor's window (ELIA-42)

The route is `/api/run` because it returns a whole run, not a list of events; the old
`/api/events` and its fake events are gone. Each visitor gets only their window, with the
pipeline's own rule (`isInWindow`): a night still going on stays, and a night starting
before 06:00 counts for the evening before. The answer is `Cache-Control: no-store`
because it depends on the visitor's moment. `createApp(clock)` takes the clock as a
parameter so tests never use the real one.

## 2026-12-07: Discard reasons, an error line and fallback reasons (ELIA-42)

A `discard` keeps `text`, the full Italian sentence: the CLI, saved runs and replays read
it. It gains an optional `name` and `reason` code, so the page can pick its own line.
Only the code's own checks set them for now (window and usual night). Discards written by
the models have no reason until the Reviewer prompt asks for codes, which needs a paid
run and a `PIPELINE_VERSION` bump; that is left for later.

A failed run logs one `error` line with only a code and whether a retry makes sense. The
log is public, and error messages can hold URLs or keys.

`RunResponse` gets an optional `fallbackReason`, allowed only with `previous` and
`sample`. No version bump: the new fields are optional and old runs still read.

## 2026-12-07: The sample run moves by whole weeks (ELIA-42)

`src/server/sample-run.ts` takes one cycle of the invented nights (Thursday 2026-12-03 to
Sunday 2026-12-13) and moves it by whole weeks onto the current cycle, so every night
keeps its weekday: a Friday party stays on Friday. Places get the click date, as in real
runs. `costUsd` is 0 because nothing was spent; we do not show a made-up cost. The data
is imported from `scripts/sample/data/` with `with { type: "json" }`, not copied, so
running `npm run sample` again is enough to update it.

## 2026-12-07: One run shape for the page, the cache and the sample

`src/shared/run.ts` defines `RunResult` (events, progress log with timings, cost, days
searched, `PIPELINE_VERSION`) and `RunResponse` (a ready run with its `source`: live, cache,
previous or sample; or a "running" marker). The Blob cache, the previous-cycle fallback and
the sample run all use it, so the page never cares where a run came from. `toRunResult`
copies only the public fields, so transcripts and raw pages cannot reach the cache.

`sourceUrl` became `string | null`: the pipeline already used `""` for "no source", and the
sample run has no source links. The progress event types moved to `src/shared/progress.ts`
because the page reads them too.

## 2026-12-07: Design research, first round (not final)

Done in a side session from 2026-12-02 to 2026-12-07, with mobile mockups. Nothing is
chosen yet, but some options are out:

- **Club flyer layout: out.** The owner liked its wordmark ("chessi" in a heavy condensed
  sans, "balla?" in an italic serif), but the rest was confusing: the button did not read
  as a button and the line-up rows were hard to read.
- **Metro line / itinerary: out.** The week drawn as a metro line (days as stations,
  nights as stops) was clearer than the flyer, but hard to follow as a metaphor.
- **Teletext look: not picked.** Memorable, but pixel type is hard to read for longer text.
- **What the owner wants:** legible, clear, little clutter. The current round compares
  three ways to order the same real nights: by day (tabs), by type of night (dance,
  afterhour, aperitivo then dancing, live shows in cruising clubs, then the fixed places),
  and by hour (each night as a bar from start to end, so overlaps and "where next" show).
- **Fixed places matter:** a real run found 19 of them against 9 dated nights, so their
  section needs real design, not a footnote.

## 2026-12-05: Shared weekly cache instead of the per-browser replay

Discussed in a side session from 2026-12-02 to 2026-12-05. A run costs real money and the
owner cannot afford many, so one saved run is shared by everyone for a week.

- **A week, not a day or 12 hours.** Few new nights appear midweek, and cost matters more
  than freshness. Nights announced after the run show up the next week; recurring ones
  are usually there already.
- **The cycle starts on Thursday.** A Friday reset was the first idea (weekend flyers come
  out late in the week), but then Monday–Thursday visitors would see the coming weekend
  from a run made 7-9 days earlier. With Thursday the weekend data are 1-3 days old.
- **The run searches up to the Sunday after the cycle,** about 11 days from a Thursday,
  because a visitor on Wednesday still wants that weekend. The page filters by each
  visitor's window, so the product rule ("from now until Sunday") does not change. More
  days may cost more per run: the token cap gets retuned after a real run.
- **First click pays, no cron** (see 2026-12-03). A Blob marker stops simultaneous first
  clicks from paying twice; it is best effort (two functions can both start), which is
  fine at this scale. The most likely double click is when the link lands in a WhatsApp
  group.
- **Only completed runs are cached, and zero events only if enough pages were read:** a
  run where most fetches failed would otherwise block the whole week with "resti a casa".
- **`PIPELINE_VERSION` in the key:** a prompt change midweek would otherwise leave the old
  run, and an old event shape would break the page.
- **Replay sped up to 5-10 s.** Replaying the real 1-3 minutes on every visit gets tiring;
  a few messages are enough to show the agents at work.
- **Fallback with real past data, then a synthetic sample**, instead of the old "demo mode"
  with invented events. The previous cycle is honest when labelled as past. The sample is
  invented (not a real run) because the repo is public: no real venue, DJ or organiser
  names, so nobody goes to a real place for a fake night.
- **Blob holds only public data:** Blob files have public URLs, and raw pages are other
  people's content. So `--redo reviewer` works only on local CLI runs.
- **Image rules, from an informal legal check** (not legal advice):
  - Event facts are not copyrighted; the database right (art. 102-bis L. 633/1941, CJEU
    C-762/19) is a low risk for a few nights.
  - Reading pages to extract data is covered by the text and data mining exception
    (art. 70-quater, D.Lgs. 177/2021), unless a site opts out in machine-readable form.
  - Copying or proxying flyers and photos is reproduction and needs permission; linking
    to an image already public is generally lawful (CJEU Svensson, GS Media, VG
    Bild-Kunst C-392/19).
  - A recognisable person at a gay night can reveal sexual orientation (GDPR art. 9,
    image rights arts. 96-97): that is the serious risk, so no crowd photos at all.
  - A linked image sends the visitor's IP to a third party (cf. LG München I, January
    2022, Google Fonts), so images load only on demand.
  - The owner sees the app as a test for friends, so the real risk is low; the rules are
    cheap to follow.
- **A service worker** (open the page offline) was accepted as an edge case, last in line.

## 2026-12-05: Sonnet by default, Opus when a task needs it

Until now every session ran on Opus 5.5 medium, including long stretches of discussion,
Linear and docs that Sonnet handles well for much less. The new rule (CLAUDE.md, "Model
choice") starts sessions on Sonnet and switches to Opus when a task hits one of six
written signals.

- The signals are written down because the model deciding is Sonnet, and a model tends to
  underestimate what it cannot see. Fixed criteria make the call less a matter of mood,
  and the owner can always override it.
- Claude proposes a switch only when one is needed, not at every message: a comment on
  the model in each reply would be noise and cost tokens.
- Switch early and do not go back mid-feature: changing model drops the prompt cache, so
  the next message resends the whole chat at full price. Going back to Sonnet happens
  through a new session.
- Delegating a whole feature to a subagent was considered and rejected: it starts cold,
  cannot ask the owner questions, loses the reasons discussed in chat, and its diff has
  to be reviewed anyway. Subagents are kept for bounded pieces: heavy reading, reviews, a
  hard but self-contained function.
- Closing a feature (commit, PR, CI, merge, Linear) is often more than ten tool calls, and each one
  resends the whole context. At the end of a long Opus session that adds up, so the
  mechanical part goes to a Sonnet subagent with a short brief. Sonnet rather than Haiku:
  a mistake in git or a merge costs more than the tokens saved, and PR descriptions are
  read by people. Asking the owner, reviews and docs stay in the session, which is the
  only place that knows what was decided.

This is a trial: `docs/model-usage-log.md` records which model did what and whether the
switches were right. After about five rows, the thresholds get reviewed.

## 2026-12-05: Social links, last entry and organiser (ELIA-35)

Many nights post their news only on Instagram, which the pipeline can't read without a
login. The profile link is usually on pages we already read (Linktree, venue sites, Hot
Dog and Main Club event pages), so code collects it for free: no Researcher field, which
would cost output tokens and could make up a handle. A page also links DJs, ticket sites
and other nights, so a link is kept only if its handle contains the night's, organiser's
or venue's name (or one of its words of 4+ letters, leaving out generic ones such as
"club"). This misses a night whose handle differs from its name (Toilet's site is
toiboy.it), but a missing link is better than a stranger's profile on a card. Only pages
read in the run that the event's block names count, at most two links per kind. A single
typed list (`kind`, `url`) keeps the card template to one loop; Telegram goes there
because `signupUrl` never takes chat links. `lastEntry` and `organizer` used to end up
in the free-text notes; the Researcher now reports them only when the night's page says
so. The "no organisers' names" rule in `details` became "no private people": a collective
is fine, a person's name is not.

## 2026-12-05: Git pre-commit hook for formatting

CI on `main` failed twice on `prettier --check` for `docs/model-usage-log.md`. A session
working in a worktree wrote that file in the main folder after merging; the Claude Code
format hook skips files outside the session's own folder, and `verify` does not run for
docs-only commits, so nothing caught it before the push. That path is the normal end of
a worktree session, so it would happen again. A git pre-commit hook covers every commit
whoever makes it. It lives in `.githooks/` and `npm install` points `core.hooksPath` at
it through the `prepare` script: no dependency such as husky. It checks only the files
being committed (about a second). `prepare` also runs in CI's `npm ci` and on Vercel,
where it is harmless; `|| exit 0` keeps the install working where there is no git
folder. Without `node_modules` the hook stops with "run npm install" rather than letting
the commit through. The script has no automated test: a test would need real git and
npx, which our tests avoid; it was checked by hand (unformatted file blocked, formatted
files and deletions pass).

## 2026-12-05: One yes for commit and push

Claude used to ask "commit?", then "push?", and the owner answered yes each time. Every
answer is a full turn: the whole conversation is sent again (mostly from the prompt cache,
so cheap, but it still counts against the plan's limits) and it slows the owner down. Now
one yes covers the whole step: commit includes push, and closing a PR includes merge,
branch deletion and Linear. Claude still asks first and still stops when something looks
wrong, so the owner keeps control of what reaches the public repo.

## 2026-12-04: Guest lists and online sign-ups

Some nights only let you in if your name is on a list, and a few need an online sign-up
days ahead. The owner's example was Armani/Privé's Thursday. Before this, it showed up only
in free text, sometimes in the card note (ELIA-33).

- **Same approach as the card.** Three fields (`signup`, `signupUrl`, `signupNote`),
  `unknown` unless a source says otherwise, and `no` only when a page says there is no
  list. `optional` covers the common case: a list exists, isn't said to be needed, and
  often buys a drink or a lower price.
- **Code first.** Hot Dog's event pages, which our code already reads, have a fixed "Per
  entrare" box, so the code reads "Nessuna lista", "Lista obbligatoria" and "in lista"
  lines itself. What is fixed per venue (Main Club's account, The Beach's Sunday guest
  list, RebelNight's "NO liste", Armani's "accrediti") is written in code. The Researcher
  fills the rest, and its answer is read with the same "any doubt is unknown" rule.
- **No chat or social links.** WhatsApp and Telegram links are often a private person's
  number, and Instagram needs a login; the note says how instead, and the link points to
  the night's page.
- **Instagram, once, by hand.** Many venues post the sign-up link only in their Instagram
  bio for a day or two. The owner logged in a new account and we looked at about ten
  profiles by hand (about 25 page views, read only). The pipeline still never reads
  Instagram: automated reads break its terms and get accounts blocked, and Vercel's servers
  are blocked faster than a home connection. What we learned went into code: the links
  usually lead to a Linktree, which plain HTTP can read.
- **Arca's card.** Le Orrende's venue, Arca, has its own card, requested online before the
  night. It went into the card table, with its sources, though they are not Arca's own site
  (the form there is JavaScript-only).

## 2026-12-04: Any membership card, with how to get it

The cards used to say only whether a night needs an ARCO card. Many Milan venues are
members-only circoli on other networks (ARCI, Arcigay, AICS, ACSI), and some cards must be
requested ahead, so finding out at the door can mean not getting in (ELIA-31).

- **Three fields, not one.** `cardNeeded`, `cardName` and `cardNote`: pages often say only
  "riservato ai soci", which is "needed, name unknown", not a guess.
- **"No" only from a source.** Before, a disco with no word on cards became "no" and a
  cruising club "ARCO". Now the Researcher writes `no` only when a page says entry is open
  to all, else `unknown`. The code reads the value the same careful way: anything it does not
  recognise, or any doubt ("unknown (probably ARCO)", "not stated", "ARCO?"), is
  unknown; "riservato ai soci" is "needed, name unknown", never a card called "riservato
  ai". English and Italian answers both count.
- **The first paid run (2026-12-04) wrote `card: yes` and put ARCO in an English note.**
  The format offered `yes` as the only literal value, so the model took it. Now the
  format lists the card names, `tessera <name>` and `members`; `card_note` must be in
  Italian, since it goes to the page without the Formatter; and if `card` names no card
  but the note does, the code takes the name from the note.
- **The note comes from code.** The same note on every ARCO card would cost output tokens
  each run, and a model could get it wrong. `membership-cards.ts` maps the spellings
  ("Arci", "tessera ARCI 2026") onto a table; the Researcher's `card_note` only carries
  what a night's own page says, and wins over the table.
- **Checked on 2026-12-04, official sites only.** ARCO (arco.lgbt/en/cards and its
  statute): issued on the spot at a club after a form and the fee, price set by the club,
  AllClubs valid a year in all ARCO clubs. ARCI (arci.it/diventa-socio): asked to the
  circolo's board, sometimes online but picked up at the circolo, no temporary cards,
  valid 1 October to 30 September. Arcigay (arcigay.it/tesseramento): online or at a
  branch, at least 10 € a year, valid 365 days, usually valid at ARCI circoli too. AICS
  and ACSI publish no rules for single members, so they have a name but no note.
- The hand-written places and weekly nights are all on ARCO's Milan list, or open to all;
  none needs another card. Runs saved before this change come out as "unknown" on
  `--resume`; no conversion.

## 2026-12-03: npm overrides for the dev server

Dependabot flagged four alerts, all in dev-only dependencies. `npm audit fix` updated
`cross-spawn`. The other three came from `@hono/vite-dev-server` 0.26.1 (the latest),
which still asks for `@hono/node-server` 1.x and `minimatch` 9, with no patched release in
those majors. `npm audit fix --force` would have downgraded the dev server to 0.25.0, so
`overrides` in `package.json` give it `@hono/node-server` 2.x and `minimatch` 11 instead.
The dev server only uses `getRequestListener`, `conninfo` and `minimatch()`, which work
the same; checked with `npm run check`, the build and a click in the `dev` preview. Drop
the overrides once a new `@hono/vite-dev-server` asks for those versions itself.

## 2026-12-03: What we took from other people's Claude Code setups

A search of how others work with Claude Code, then a second pass against the official docs
and this repo to drop whatever costs money or adds risk (ELIA-28).

- **`verify` skill** (`.claude/skills/verify/`). Since v2.1.286, Claude Code tells Claude
  to run a project skill named `verify` right before each commit, except for changes to
  docs or tests. This only works while Claude may invoke the skill (no
  `disable-model-invocation`) and `includeGitInstructions` is on. Ours runs
  `npm run check`, about 25 s per commit, and skips it when a check in the same turn
  already passed. Commits of only tests skip `verify`, yet they can break the typecheck or
  lint, so the rule "run `npm run check` before every commit" stays. It also replaces the bundled `/verify`, which builds and drives the app;
  the `run` skill and the `dev` preview still cover that. Claude Code reads the skill when
  a session starts, and the docs do not say whether the desktop app does this.
- **`deny` rules for `Read(./.env)` and `Edit(./.env)`**, so the key cannot end up in a
  transcript by accident. They cover Read, `@` mentions and `cat`-like Bash commands; on
  Grep and Glob they are best-effort. There is no `.env.*` pattern, which would also block
  `.env.example`. Node's `--env-file` opens the file itself, so the pipeline still gets
  the key (tested).
- **Vercel connector read-only by rule:** it has over 200 tools, including deleting
  projects and editing env vars.
- **CodeQL default setup** on the GitHub repo: free on public repos, Actions minutes
  included. It matters most for the server, which takes requests from anyone. The ruleset
  still requires only `check`, so alerts show in the Security tab without blocking a
  merge.
- **Evals** for prompt changes are filed as ELIA-29 and a weekly source check as ELIA-30,
  with their costs and pitfalls.
- **Dropped:**
  - `REVIEW.md`: the local `/code-review` does not read it. Only the managed Code Review
    on GitHub does, which needs a Team or Enterprise plan and is billed on top.
  - Linear's coding agent: it runs on Linear AI credits or an API key, not on the Claude
    subscription. The desktop app already does the same work.
  - Cloud scheduled tasks: they run in auto mode with write access to every connector by
    default, and an agent that reads arbitrary event sites with that access is open to
    prompt injection.
  - Batch API for the pipeline: it would save cents, and it needs extra code and waits up
    to 24 hours.
  - Path-scoped rules (`.claude/rules/` with `paths:`): they load only when Claude touches
    matching files, not when a rule comes up in chat, and can drop out after `/compact`.
    Product rules stay in `CLAUDE.md`.
  - Explanatory output style (longer replies, overlaps the "Da sapere" line), the
    `typescript-lsp` plugin (global install, `tsc` already runs in `npm run check`),
    Context7, and the "You Should Know" mod (extra tokens, desktop support unclear).
- **Later:** subagents on a cheaper model after five rows of the model usage log, as
  planned. `/claude-api harness-audit` and `latency-optimize` once the CLI reaches 2.1.335
  and 2.1.319; their proposals must be checked against this file, since dynamic filtering
  and a second research round were dropped on purpose.
- **Shared cache, if it comes:** a daily Vercel cron would pay for a run every day, about
  $5–6 a month, even when nobody clicks. Cheaper: the first click of the day pays, the run
  goes to Vercel Blob and later clicks replay it. On Hobby, Blob over quota is blocked for
  30 days instead of billed, so the code must fall back to a real run when Blob fails.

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
