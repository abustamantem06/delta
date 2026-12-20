# delta

A one-screen League of Legends build calculator. Static site, no backend. Design: `docs/design.md`.

## Commands

- `pnpm install` (Node ≥ 22.22, see `.nvmrc`)
- `pnpm verify`: typecheck, lint, format check, tests, build. The one command that says "it works".
- `pnpm --filter web dev`: local dev server
- `pnpm e2e`: Playwright end-to-end tests (added in 001)

## Verification

- `pnpm verify` must exit 0 and print `Tests  N passed`. Done means pasting that output.
- Fix the code, not the test. For bugs use `/fix`: failing test first, then the fix.

## Conventions

- TypeScript strict. Small files with one job each.
- Public repo: never write personal information in files, commits or comments. Say "the maintainer".
- Conventional commits, each ending with the `Co-Authored-By` trailer for Claude.
- Generated files (`packages/data/patches/**`, `pnpm-lock.yaml`) are never hand-edited; hooks block it.

## Architecture

- `apps/web`: Vite + React SPA, deployed as Cloudflare Workers static assets.
- `packages/engine`: pure math (no I/O, no browser APIs). Stays pure.
- `packages/data`: per-patch game data pipeline (Data Dragon + CommunityDragon).
- `intent/NNN-slug/`: `intent.md` → `spec.md` → `plan.md` for every change.
- `.claude/`: hooks, skills, settings. `.github/workflows/`: CI, review, release.

## The loop

1. `/intent` writes `intent/NNN-slug/intent.md` as a PR. Merge = accepted.
2. `/spec` writes `spec.md` next to it as a PR. Merge = approved.
3. Build sessions start in plan mode from `spec.md`. Commit the approved `plan.md`; if the work departs from it, update `plan.md` in the same PR.
4. Open a PR. Claude reviews it against `REVIEW.md`. Only the maintainer merges and approves releases. Never use `@claude` on a PR from a fork.

Parallel work: `claude --worktree <name>`, 2–3 sessions at most, split by files using `plan.md`.
Auto mode is fine when the spec is tight, the blast radius is small and tests cover the change.

## Things Claude gets wrong

Add a line here when the same mistake happens twice.
