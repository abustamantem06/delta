# delta: design

Status: draft for approval. Date: 2026-12-19. Owner: maintainer.

## TL;DR

- **What:** a League of Legends **build calculator**, competing with LoL Math on **simplicity**. Pick a champion, a level, up to 6 items and a target, and see final stats, damage per auto-attack, DPS and time to kill. It updates instantly, on one screen.
- **Data:** static game data only (Data Dragon + CommunityDragon), turned into one clean, versioned JSON file per patch. No Riot API key, no backend.
- **Stack:** Vite + React + TypeScript static site, pure `engine` package for the math, hosted on Cloudflare Workers static assets (free). PR previews, gated production release, one-command rollback.
- **Why this repo exists:** to see the **AI-native SDLC playbook** working for real. v1 ships quickly, then a planned backlog of changes (abilities, passives, the optimizer, patch days, bugs, incidents) each exercises different plays, and `METRICS.md` shows the benefits in numbers.

## 1. Intent and why

The maintainer wants a public project where the whole AI-native SDLC playbook (claude.com, Aug 2026) runs for real: first a small release, then many changes through the loop, so the process and its benefits are visible over time. The product is a direct competitor to LoL Math (lolmath.pages.dev), a League build calculator and item optimizer, differentiated by a **simpler UX**. It is our own design, not a copy of their site.

Success looks like:

1. v1 is live: a player gets correct numbers for a build in a few clicks, on desktop and mobile.
2. Every change after the foundation travels the loop: `intent.md` → `spec.md` → `plan.md` → PR with Claude review → the maintainer merges → approved release → monitored → a probe failure or a new patch writes the next `intent.md`.
3. By backlog item 010, `METRICS.md` shows measured outcomes (time from intent to merge, first-pass merges, review rounds, defects caught before vs after release).

## 2. Goals, non-goals, anti-goals

**Goals (v1, the calculator)**

- Champion picker (search by name), level 1–18.
- Up to 6 item slots with a searchable picker: completed Summoner's Rift items plus boots. The current patch's items only.
- Target: presets (squishy, bruiser, tank, as HP/armor/MR at a chosen level) or custom numbers.
- Results: final stats (AD, AP, attack speed, crit chance, crit damage, lethality, % armor pen, magic pen, HP, armor, MR, ability haste, move speed), damage per auto (non-crit, crit, expected), auto-attack DPS, time to kill the target with autos, and total gold.
- Every number has a "how is this calculated" tooltip with the formula.
- A patch label ("Patch 16.24") and the Riot legal boilerplate in the footer.
- The full playbook set up in the repo (section 8).

**Simple UX rules (the differentiator; owned by the `ux-policy` skill)**

- One screen. No sign-up, no ads, no modal chains.
- Results update as you change anything. There is no Calculate button.
- Good defaults: a popular champion, level 11, the squishy target.
- Never more than one click to change any input. Keyboard-first pickers.
- Mobile works as well as desktop.

**Non-goals for v1 (planned backlog, section 9)**

- Ability damage, item passives and on-hit effects, runes, the build optimizer, shareable URLs, other maps or modes.
- v1 is honest about this: the results panel says "Includes champion and item stats. Item passives and abilities coming soon."
- **Special cases (Claude's call):** some passives change core stats or how autos work, so ignoring them would give wrong numbers. A small, reviewed `packages/data/special-cases.json` lists them:
  - **Item passives that are pure stat math** (for example Rabadon's AP multiplier, stacking items at a chosen stack count) are **modeled in v1**.
  - **Champions whose innate passive changes auto-attacks** (for example Jhin, Yasuo/Yone, Graves, Kalista, Ashe, and Cassiopeia, who can't buy boots) stay pickable but show a **visible warning on the affected numbers**: "Jhin's passive changes this; not modeled yet". Backlog 006 models them.
  - An eval fails if a champion or item with a known special case has neither a model nor a warning.

**Anti-goals (a failure even if it works)**

- Wrong numbers presented as right. Every formula is cited and covered by evals with known values.
- A cluttered screen. If a feature makes the main screen busier, it goes behind progressive disclosure.
- Process theater: a playbook file nothing reads or enforces.
- Paid services or keys. Free tiers plus the maintainer's existing Claude subscription only.

## 3. Constraints

- **Cost: free.** Public GitHub repo (unlimited Actions minutes, rulesets and environment approvals included), Cloudflare free tier, Claude through the maintainer's subscription (`claude setup-token` → `CLAUDE_CODE_OAUTH_TOKEN`).
- **Data sources (checked 2026-12-19):**
  - Data Dragon `https://ddragon.leagueoflegends.com/api/versions.json` (current 16.24.1): champion base stats and growth, item stats, gold, build paths, map availability, images.
  - CommunityDragon `https://raw.communitydragon.org/latest/...`: the game's own data files. `game/items.cdtb.bin.json` has exact item values that Data Dragon leaves in text (for example lethality). `game/data/characters/<name>/<name>.bin.json` has ability `DataValues` and `mSpellCalculations`, needed from backlog 005 onward. It's unofficial and community-run, so the data pipeline validates it strictly.
  - CommunityDragon `latest` can move ahead of Data Dragon on patch day. The pipeline pins both to the same patch, or refuses to build.
- **Riot's legal boilerplate** in the footer ("delta isn't endorsed by Riot Games…"). Riot IDs aren't used, since there are no player lookups.
- **Solo team.** The maintainer plays every human role: originator, product owner, tech lead, code owner, release manager and on-call.

## 4. Approaches considered

| Approach                                                                                        | Trade-off                                                                                                                              | Verdict    |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Next.js (SSG) on Vercel                                                                         | Polished previews, but heavy for one interactive screen, and Hobby is non-commercial only                                              | Rejected   |
| Static site on GitHub Pages                                                                     | Simplest hosting, but no PR previews and no rollback command, both of which the playbook needs                                         | Rejected   |
| Vite + React SPA + a small API backend                                                          | A server for nothing: everything can be computed in the browser from static data                                                       | Rejected   |
| **Vite + React + TypeScript static SPA, pure engine package, Cloudflare Workers static assets** | No backend to run or secure. Instant updates in the browser. Workers Builds posts a preview URL on each PR. `wrangler rollback`. Free. | **Chosen** |
| Svelte or Solid instead of React                                                                | Smaller bundles, but React is what agents and most contributors know best                                                              | Rejected   |

Claude's call (the maintainer delegated the stack).

## 5. Architecture

### 5a. Repo layout

```
delta/
├── intent/                      # one folder per piece of work: intent.md → spec.md → plan.md
│   ├── TEMPLATE.md
│   └── 001-build-calculator/
├── packages/
│   ├── engine/                  # PURE math: (champion, level, items, target) → stats + damage. No I/O.
│   └── data/                    # data pipeline + generated per-patch game data
│       ├── scripts/build.ts     # fetch DDragon + CDragon for a patch → normalize → validate
│       └── patches/16.24.1.json # generated, reviewed in PRs, protected from hand edits
├── apps/web/                    # Vite + React SPA (static) + wrangler config
├── evals/
│   ├── engine/                  # exact-number cases (deterministic, run in Vitest)
│   └── agent/                   # Claude tasks + checks (playbook "continuous evals")
├── ops/
│   ├── bands.yaml               # control bands + tiers
│   ├── detect/                  # deterministic anomaly detection (unit tested)
│   ├── lessons.md               # post-mortems
│   └── managed-settings.example.json
├── .claude/{settings.json,hooks/,skills/,agents/}
├── .github/workflows/
├── CLAUDE.md  REVIEW.md  METRICS.md  CODEOWNERS
```

Dependency rule: `engine` imports nothing internal and no browser or network APIs. `data` produces JSON that matches types the engine exports. `apps/web` wires them together. A lint rule enforces this (the builder picks the tool).

### 5b. Data pipeline (`packages/data`)

1. `pnpm data:build [patch]` fetches Data Dragon `champion.json` + `item.json` and CommunityDragon `items.cdtb.bin.json` for **the same patch**.
2. It normalizes them into one file: champions (id, name, image, base stats and growth, attack speed ratio) and items (id, name, image, gold, stats incl. lethality, magic pen, ability haste, whether it's a completed SR item or boots).
3. It validates with zod: every stat is a number, no unfilled placeholders, every item referenced in eval cases exists.
4. It writes `patches/<patch>.json` and a summary of changes from the previous patch ("Infinity Edge: crit damage 40% → 35%"). The summary becomes the PR description.
5. Generated files are protected: a hook blocks hand edits, and fixes go through the script or a small reviewed `overrides.json`.

No LLM in the product or the pipeline. The data transform is deterministic.

### 5c. Engine (`packages/engine`)

- `computeStats(champion, level, items) → Stats` and `computeAutoDamage(stats, target) → { perHit, crit, expected, dps, timeToKill }`.
- Formulas follow the League of Legends wiki. Each function cites its source page in one line: per-level growth curve, attack speed (base × (1 + bonus%), ratio, 2.5 cap), crit, damage reduction from armor and MR, and the order of armor reduction and penetration.
- Pure functions, no rounding until display. Display rounding rules are part of the spec.
- Built so later changes are additive: abilities (005), passives (006) and the optimizer (009) consume the same `Stats`.

### 5d. Web UI (one screen)

```
┌ delta ─────────────────────────────────────────────── Patch 16.24 ┐
│ YOU                       BUILD                     TARGET         │
│ [Jinx ▾]  Level [==11==]  [IE][PD][LDR][  ][  ][ ]  (•)Squishy     │
│                           Gold: 9,600               ( )Bruiser     │
│                                                     ( )Tank  ( )Custom│
│ ──────────────────────────────────────────────────────────────────  │
│ Per auto: 212   Crit: 371   Expected: 290   DPS: 412   Kill: 4.1s   │
│ AD 214 · AS 1.12 · Crit 50% · Lethality 0 · Armor pen 35% · …  (i) │
│ Includes champion + item stats. Passives and abilities coming soon.│
│ footer: Riot legal boilerplate                                      │
└─────────────────────────────────────────────────────────────────────┘
```

- Mobile: You, Build, Target and Results stack vertically, with results pinned at the top.
- The item picker filters as you type, groups items by role tags, and shows gold and stats on hover or focus.
- Accessible: keyboard throughout, visible focus, contrast, alt text on icons.
- State lives in React. URL sharing is backlog 007.

## 6. Evals

- **Engine evals** (`evals/engine/*.json`): champion, level, items, target → expected numbers with a tolerance (for example ±0.5). Run on every PR inside `pnpm verify`. Starting set: about 15 cases covering growth, attack speed cap, crit, armor and pen order.
  - **What gates 001 (Claude's call):** worked examples from the wiki plus hand-computed cases, each with a `source` field.
  - **Practice Tool readings that the maintainer captures** (stats panel screenshots + values, same patch as the data file) are a follow-up eval PR, not a blocker. They're tagged `source: practice-tool` and pinned to a patch. Patch watch re-checks them, and flags stale ones instead of silently failing.
- **Agent evals** (`evals/agent/*.json`): Claude tasks with checks, per the playbook. They run on PRs that touch `CLAUDE.md` or `.claude/**`, and on a schedule. Start with about 8 cases. Every incident and every security fix adds one.

## 7. Hosting and delivery

- **Previews:** Cloudflare Workers Builds connected to the repo posts a preview URL on every PR. E2E tests and the verifier subagent run against it.
- **Staging:** the `main` branch preview alias.
- **Production:** `release.yml` (manual dispatch, GitHub environment `production` with the maintainer as required reviewer) runs `wrangler deploy`. A `rollback` input runs `wrangler rollback`. Each release appends a line to `METRICS.md` and `CHANGELOG.md`.
- **Secrets:** `CLOUDFLARE_API_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`. The site itself has no secrets.

## 8. The AI-native SDLC in this repo

"Stand-in" marks where a free personal setup can't do the exact thing, and what replaces it.

### Plan

- **Capture as intent.md:** `intent/TEMPLATE.md` (problem, proposed outcome, affected users and systems, constraints, open questions). An `/intent` skill interviews you and opens the intent as a PR. **Merging it = accepted.** Public feature requests come in as GitHub issues through an issue form. **Only after the maintainer adds the `triage` label** does a read-only Claude job turn the issue into a draft intent PR, with no write access to code. Strangers can't spend Claude usage.
- **Source of truth:** the repo (the playbook's configuration a). Issues link to intent IDs.

### Design

- **Requirements and design:** the `/spec` skill turns an accepted intent into `spec.md`, guided by the `game-math`, `ux-policy` and `secure-web-review` skills, and flags conflicts. Run by hand first, then automated: `spec-on-intent.yml` drafts `spec.md` as a PR when an intent PR merges. **Merging the spec = approved.**
- **Claude Design** stand-in: the spec carries an ASCII or HTML mock, and Playwright screenshots are compared against it.

### Build

- **Plan mode as default:** every build session starts in plan mode with `intent.md` + `spec.md`. The approved `plan.md` is committed next to them, and departures update it in the same PR. `REVIEW.md`'s compliance pass checks the diff against it.
- **Auto mode:** turned on once hooks, skills and `pnpm verify` exist (end of the foundation), for work with a tight spec, small blast radius and test coverage. `CLAUDE.md` says which work qualifies.
- **CLAUDE.md:** under one page: Commands, Verification (with success signals), Conventions, Architecture, "Things Claude gets wrong". A mistake made twice gets a line.
- **Skills:** `game-math` (formula sources, how to add a stat, rounding rules), `ux-policy` (the simple-UX rules in §2), `secure-web-review` (URL and input parsing, CSP, dependencies; runs a check script), `data-pipeline` (how to bump a patch, overrides), plus the workflow skills `intent`, `spec`, `fix`, `babysit-pr`. Each skill has a trigger test in `evals/agent`.
- **Build-time hooks:**
  - `PreToolUse` on Edit/Write: block generated data and lockfile edits, block secrets.
  - `PostToolUse` on Edit/Write: prettier + eslint on the changed file.
  - Fix-mode guard: `/fix` creates `.claude/state/fix-mode`, and while it exists edits to `*.test.ts` and `evals/**` are blocked.
- **Parallel sessions and subagents:** `CLAUDE.md` documents `claude --worktree <name>` (2–3 sessions, work split by files using `plan.md`). `.claude/agents/`:
  - `verifier` (Bash + Read only): runs the app, takes Playwright screenshots, checks numbers against evals, reports and never fixes
  - `simplifier`
  - `researcher`

### Test

- **Feedback loop:** `pnpm verify` (typecheck, lint, boundaries, unit tests, engine evals, build) exits non-zero on failure. `pnpm e2e` runs Playwright. `CLAUDE.md` shows the healthy output, and "done" requires pasting it. Bugs: failing test first and committed, then the fix with the test untouched (fix-mode hook).
- **Continuous evals in CI:** §6. `agent-evals.yml` is gated on pass rate.

### Deploy

- **AI in the PR review loop:** `claude-review.yml` (claude-code-action) reviews every PR against `REVIEW.md`:
  - passes for bugs, security, and compliance with spec and plan
  - Important vs Nit, with nits capped at 5
  - a severity tally published as a check
  - `@claude` on a comment pushes a fix (only from users with write access)
  - the `babysit-pr` skill sweeps comments and checks until only human sign-off remains
  - findings feed `CLAUDE.md`
- **Outside contributors (Claude's call):** v1 assumes only the maintainer opens PRs. Fork PRs get no secrets, so the required Claude review can't run on them and they stay blocked. Opening up to outside PRs safely (a label-triggered review, never `pull_request_target` with checkout) is a later intent.
- **Separation of duties:** Claude never merges. `gh pr merge` and `git push origin main` are denied in permissions and blocked by a hook. A ruleset on `main` requires a PR and passing checks (verify, e2e, engine evals, 0 Important findings). Solo caveat: GitHub won't let you approve your own PR, so the human gate is the maintainer's merge. Claude can't merge, so it holds.
- **Hooks as approval gates:**
  - Local: a `PreToolUse` Bash hook (`production-gate.sh`) blocks `wrangler deploy`/`rollback` to production and `gh workflow run release*` unless `RELEASE_APPROVAL` is set, and explains how to get approval.
  - CI: the `production` environment requires the maintainer's approval.
  - Managed settings stand-in: `ops/managed-settings.example.json`, documented but not installed, since installing it would lock down every Claude Code project on the maintainer's machine.
- **CI/CD integration:** read-only Claude first: when CI fails, a step runs `claude -p` to triage the log into a PR comment. Write steps only ever produce PRs. No production credentials in agent jobs.

### Maintain

- **Closing the loop:** `probe.yml` runs every 15 minutes. Playwright loads production, runs 3 golden builds and compares the numbers. It records pass/fail, load time and JS errors to a CSV on a `metrics` branch. `ops/detect` (TypeScript, unit tested, no model) applies rolling bands with Western Electric rules from `ops/bands.yaml`:
  - beyond 1σ: log only
  - beyond 2σ: read-only `claude -p` diagnosis, posted as an issue with a draft `intent.md`
  - beyond 3σ, or any wrong golden number: also opens the intent PR and suggests the pre-approved rollback, which still needs approval
    Each fix adds an eval.
- **Patch watch:** `patch-watch.yml` runs daily. On a new Data Dragon version it runs the pipeline and opens a PR with the new patch data, the change summary, `intent/NNN-patch-X/intent.md` and the eval results. **This happens every two weeks, for real.**
- **Recurring scans:** Claude Security stand-in (Enterprise only). `security-scan.yml` runs weekly: `claude -p` with `secure-web-review`, plus `pnpm audit` and gitleaks. Findings become issues or intents, and each fixed class of bug adds an eval.
- **Claude on call:** Claude Tag stand-in (Slack). An issue labeled `incident` triggers claude-code-action. It checks production, recent releases and probe data, replies in the thread, and opens a PR adding the post-mortem to `ops/lessons.md`.

### Claude usage budget

Everything in CI runs on the maintainer's subscription and shares limits with their own sessions. The defaults below fit the maintainer's current plan:

- Claude PR review runs on every PR when it's opened, and again on each new push. Drafts are skipped.
- Agent evals run on PRs that touch `CLAUDE.md` or `.claude/**`, and **nightly**.
- Probe diagnosis is capped at **5 Claude runs per day**. After that, issues are opened without a diagnosis.
- Patch-watch PRs get the normal review. The security scan runs weekly.
  All of these live in one config file (`.github/claude-budget.yml`), so tuning them is a one-line PR. If CI starts eating into the maintainer's own session limits, review moves to "ready for review only" first.

### Measuring benefits

`METRICS.md` gets one row per merged intent: intent → spec → plan → merge timestamps, review rounds, whether it merged on the first try, and whether there were defects after release. It's filled in by a small script from git and GitHub data at release time. It is how the demo shows the benefits, not just the process.

## 9. Backlog after v1 (each item exercises different plays)

| #   | Change                                                                                                                        | Plays it exercises                                               |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 002 | Target = an enemy champion at a level + their items                                                                           | Full loop on a feature, plan mode, verifier screenshots          |
| 003 | Bug: % armor pen and lethality applied in the wrong order (a real one if it appears, otherwise a seeded one, labeled as such) | Failing test first, fix-mode hook                                |
| 004 | Item compare: swap one slot and see the difference in every number                                                            | UX skill, design stage                                           |
| 005 | Ability damage (Q/W/E/R) from CommunityDragon data                                                                            | Big change split across parallel worktrees and subagents         |
| 006 | Item passives and on-hit effects                                                                                              | Spec flags data conflicts, more evals                            |
| 007 | Shareable build URLs                                                                                                          | `secure-web-review`, input validation                            |
| 008 | Patch day (when it lands): data changes, evals flip                                                                           | Maintain loop, triggered by the real world                       |
| 009 | Optimizer: best item for a slot, then the best full build                                                                     | Performance, evals as a safety net, rehearsed rollback           |
| 010 | Runes                                                                                                                         | Policy and spec conflicts, agent evals after `CLAUDE.md` changes |

Incidents and security findings are added when they happen. If none happen by 009, one is staged as a labeled drill.

## 10. Suggested build order

1. **Foundation:** rename the default branch to `main`, the pnpm workspace, `pnpm verify`, `CLAUDE.md`, `.claude/` settings + hooks, the `intent` and `spec` skills, `REVIEW.md`, CI + Claude review, the ruleset, Cloudflare previews + the gated release. A "hello" page released through the gate proves the pipe.
2. **001 through the loop:** this design becomes `intent/001-build-calculator/intent.md` → `spec.md` → plan mode → `plan.md` → build data pipeline, engine, web → PR → review → merge → release.
3. **Evals and agents:** engine evals land with 001. Agent evals, policy skills and subagents right after.
4. **Maintain:** probes + detect + bands, patch watch, security scan, the incident workflow, `METRICS.md`.
5. **Backlog 002 onward.**

## 11. Left to the builder

- Exact tool versions and configs (eslint, the boundary tool, Playwright, zod).
- The visual design within the UX rules in §2.
- Target preset values (HP, armor, MR per preset).
- Display rounding rules (proposed in the spec).
- The exact `claude -p` prompts for triage, diagnosis, spec drafting and patch summaries.
- How the metrics CSV is stored on the `metrics` branch.
