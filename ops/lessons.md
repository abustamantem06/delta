# Lessons

Post-mortems and surprises, newest first. Each entry: what happened, why, what changed.

## 2026-12-19: The first review-gate PR can't pass its own gate

**What happened.** The Foundation PR (#1) added `claude-review.yml`, a required check on `main`. The check failed: `claude-code-action` refuses to run a workflow whose content differs from the default branch's copy, and `main` had no copy yet.

**Why.** It's a deliberate security check in the action. Without it, any PR could rewrite the review workflow to misuse its token. A required review check plus that rule means the PR that introduces the review, or later changes it, needs a human.

**What changed.** `docs/setup.md` §4 documents a one-time, logged bypass (repository admin, pull requests only, removed after the merge). Future edits to `claude-review.yml` use the same route. That fits the design: guardrail changes need the maintainer.

## 2026-12-19: Cloudflare builds had no pnpm and no build token

**What happened.** The first Workers Builds run failed with `No preset version installed for command pnpm`, and the build settings reported the build API token as unavailable.

**Why.** The build image only provides pnpm versions it has presets for, and it doesn't read `packageManager` by itself. The build token is separate from the GitHub release token and wasn't created at import time.

**What changed.** `docs/setup.md` §2 now sets `PNPM_VERSION` (matching `packageManager`) and an exact `NODE_VERSION`, and creates a dedicated build token. Builds of `main` failing before the first merge is expected, and now documented.
