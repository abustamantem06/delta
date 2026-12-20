---
name: spec
description: Turn an accepted intent.md into a spec.md (the Design stage). Use when an intent PR has merged, or someone says "/spec NNN".
---

# Write the spec

1. Read `intent/NNN-*/intent.md`, `docs/design.md` and `CLAUDE.md`, plus the code the change touches.
2. Write `intent/NNN-*/spec.md` with these sections:
   - Behavior: what the user does and sees, step by step
   - UI states: loading, empty, error, success (with an ASCII mock when there is UI)
   - Exact values: numbers, copy, limits
   - Eval cases: inputs and expected outputs that prove it works
   - Out of scope
3. Under **Flags**, list every conflict with the design, `CLAUDE.md` or an earlier spec, and every open question the product owner must answer. Never resolve a conflict silently.
4. Branch `spec/NNN-<slug>`, commit, open a PR titled `spec: NNN <title>`. Merging it means the spec is approved; the next step is plan mode.
