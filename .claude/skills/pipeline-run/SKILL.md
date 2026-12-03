---
name: pipeline-run
description: Run the real Chessiballa agent pipeline (paid Claude API calls) and report what it found. Use for any `npm run pipeline` run - a full run, `--resume` of a failed run, `--redo reviewer|formatter` after a prompt change, or a model/effort comparison - and when the owner asks what a run cost or what changed since the last one.
---

# Pipeline run

Every real run spends money from the project's prepaid credit. The owner approves each
run, including `--redo`. `ask` rules in `.claude/settings.json` make the app ask too
when the command starts the pipeline the usual ways, but they are only a safety net and
the app's prompt shows no cost: the estimate and the question come from you.

## 1. Say what the run is for

One sentence: what we want to learn (a prompt change, a model, a new source, a fix). If a
cheaper run answers the same question, propose that instead:

- prompt change in the Reviewer or Formatter: `-- --resume runs/<file>.json --redo reviewer`
  (or `formatter`) reuses the paid research of a saved run;
- a failed run: `-- --resume runs/<file>.json` continues without paying its first steps.

## 2. Estimate from earlier runs

Run `npm run runs` (free: it only reads `runs/`). Each line shows events, cost, seconds,
web searches and models. Pick runs with the same models and the same kind of run:

- full runs search the web and cost the most;
- `--redo` runs show 0 searches and cost a few cents (0 searches at a normal cost was an
  experiment without web tools, not a redo);
- a FAILED line still cost money (the first Opus run cost about $1.46).

Give a range ("about $0.15–0.25, 2 minutes"), not one number. For a model never used
before, scale by the prices in `src/agents/models.ts` and say it is a guess.

## 3. Ask, in Italian, and wait

Show the exact command, the estimate, the duration and the reason. Run nothing until the
owner says yes in chat. A yes covers that one run only.

## 4. Run in the background

Start `npm run pipeline -- <flags>` with `run_in_background`. Do not poll: you are told
when it ends. The run is saved under `runs/` even when it fails.

## 5. Report

Run `npm run runs -- latest` (or `-- runs/<file>.json --against runs/<other>.json` to
compare with a chosen baseline, e.g. the last run before a prompt change). Then tell the
owner, in Italian and in a few lines:

- cost, time, tokens, against the estimate and the previous run;
- how many dance nights and extras, and the certainty labels;
- nights that are new, gone or relabelled, from the report.

Then add the judgement the script cannot make. Check each new or gone night against
"Product behaviour" in `CLAUDE.md`: is it in Milan or the hinterland, gay male or strongly
gay-friendly, a night where people dance, inside the time window? The script matches nights by
name and date, so a night that was renamed or moved shows up as one new and one gone:
pair those up first. A night that vanished may be a real loss (a regression) or a correct drop: say which you think and why. For
details, read the run file: `events`, the `discard` lines in `log`, and each step's text
in `transcript`.

## 6. After the run

- Failed: say at which step and offer `--resume runs/<file>.json`, with a new estimate.
- `runs/` is git-ignored because it holds scraped data: never commit or paste it whole.
- If the run changes a default (model, effort, caps), record the numbers in
  `docs/decisions.md` and the Linear issue (e.g. ELIA-9 for the token cap).
