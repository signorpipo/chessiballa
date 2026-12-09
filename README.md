# Chessiballa?

A web page with one button that finds gay dance nights in Milan and the surrounding area,
from today until Sunday. ("Chessiballa?" is Italian chat-speak for "what are we dancing
to?")

The button starts three Claude agents. A researcher searches the web, a reviewer drops
anything off-topic or outside the dates, and a formatter turns what is left into event
cards. While they work, the page shows what they are doing. The UI is in Italian and
designed for phones.

The project is a toy, and also a way to learn Claude Code, building agents on the Claude
API, GitHub and Linear.

## How it works

- Each event is labelled _confirmed_, _recurring_ or _unverified_.
- There is one search per week, shared by everyone. The first click of the week pays for a
  real run; later clicks replay it, sped up, and each visitor sees only the nights still
  ahead of them.
- If a run can't happen, the page shows last week's run marked as past, or else a sample
  run with made-up nights.
- Spending is capped by a total budget, a per-run token limit and an expiry date.

> Work in progress. The pipeline runs from the command line; the page still shows only
> the sample run. [CLAUDE.md](CLAUDE.md) has the full spec, conventions and roadmap.

## Getting started

Requires Node.js 24.

```sh
npm install
cp .env.example .env   # then add your Anthropic API key
npm run dev            # page and API on http://localhost:5173
```

## Scripts

| Command                | What it does                                              |
| ---------------------- | --------------------------------------------------------- |
| `npm run dev`          | Local server: the page and the API on one URL             |
| `npm run build`        | Production build of the page                              |
| `npm run pipeline`     | One real pipeline run from the terminal (**costs money**) |
| `npm run runs`         | One line per saved run: events, cost, time, models        |
| `npm run sample`       | Rebuilds the made-up sample nights and their flyers       |
| `npm run typecheck`    | Type-check with TypeScript                                |
| `npm run lint`         | Lint with ESLint                                          |
| `npm run format`       | Format everything with Prettier                           |
| `npm run format:check` | Check formatting                                          |
| `npm test`             | Run the tests (no API calls, no network)                  |
| `npm run check`        | Typecheck, lint, format check and tests                   |
