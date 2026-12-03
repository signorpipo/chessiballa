---
name: verify
description: Run the Chessiballa checks (npm run check - typecheck, lint, format check, tests) and stop the commit if they fail. Claude Code runs it right before each commit; also use it when the owner asks whether the code is green.
---

# Verify

Claude Code runs a project skill named `verify` right before each commit, except for
changes to docs or tests. In this repo it replaces the bundled `/verify`.

1. If `npm run check` already passed in this turn and no file changed since, say so and
   stop: one run is enough.
2. Run `npm run check` (about 25 s, free: the tests use fake Claude and a fake network).
   Never run `npm run pipeline` here: real runs cost money and need the owner's yes.
3. If it fails, fix the cause and run it again. Do not commit while it is red, and do not
   skip or weaken a test to make it pass.
4. Report in one line: passed, or what still fails.
