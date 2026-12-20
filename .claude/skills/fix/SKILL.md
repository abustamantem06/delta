---
name: fix
description: Fix a bug test-first with tests locked. Use when fixing any bug, failing behavior or wrong number, or when someone says "/fix".
---

# Fix a bug, test first

1. Write a test that reproduces the bug. Run it and confirm it fails for the reason in the bug report, not for a typo.
2. Commit the failing test.
3. Turn on fix mode: `mkdir -p .claude/state && touch .claude/state/fix-mode`. From now on hooks block edits to `*.test.*` and `evals/**`.
4. Fix the code until the test passes. Do not touch the test.
5. Run `pnpm verify` and paste the output.
6. Delete `.claude/state/fix-mode` and commit the fix.
