---
name: intent
description: Capture a new idea, bug report or request as an intent.md (the Plan stage of the loop). Use when someone describes a problem or a feature they want, or says "/intent".
---

# Capture an intent

1. Interview the originator with at most 5 questions, one at a time: the problem, who has it, what "done" looks like, constraints, what is unknown. Skip anything they already said.
2. Pick the next number: one more than the highest `intent/NNN-*` folder, 3 digits.
3. Create branch `intent/NNN-<slug>` and write `intent/NNN-<slug>/intent.md` from `intent/TEMPLATE.md`. Plain words; no solution design.
4. Commit, push the branch and open a PR titled `intent: NNN <title>`.
5. Tell the originator: merging the PR means the product owner accepted it. The next step is `/spec`.
