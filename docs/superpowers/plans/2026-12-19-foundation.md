# Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set up the repo machinery the AI-native SDLC loop runs on: workspace and `pnpm verify`, guardrail hooks, `CLAUDE.md` and `REVIEW.md`, intent/spec/fix skills, CI with Claude review, and a gated Cloudflare release. Prove the machinery by shipping a "hello" page through it.

**Architecture:** A pnpm monorepo. `apps/web` is a Vite + React static site deployed as Cloudflare Workers static assets. Claude Code guardrails are Node `.mjs` hook scripts under `.claude/hooks/`, unit tested with Vitest. GitHub Actions runs verify, Claude review and the manual release. A GitHub ruleset on `main` and the `production` environment are the hard gates.

**Tech Stack:** Node ≥ 22, pnpm (via corepack), TypeScript (strict), Vite, React 19, Vitest + Testing Library, ESLint (flat config, typescript-eslint), Prettier, Wrangler, GitHub Actions, `anthropics/claude-code-action@v1`.

**Spec:** `docs/design.md` (§5a layout, §7 hosting, §8 SDLC, §10 step 1). Out of scope here: the package-boundary lint rule (arrives with the first packages in 001), the `babysit-pr` skill (needs `gh`), data pipeline, engine, the calculator UI (all feature 001, built through the loop), agent evals, subagents, policy skills, Maintain workflows, `METRICS.md`, `.github/claude-budget.yml` (later plans).

## Global Constraints

- Public repo: **no personal information** in any file, commit or workflow. Say "the maintainer". Commits use the repo-local git identity already configured. No plan, price, email or machine details.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- A project-level `.npmrc` with `registry=https://registry.npmjs.org/` is required: the machine's global npm config points at a private registry.
- Node ≥ 22. `packageManager` is pinned in the root `package.json`. TypeScript `strict: true`.
- Free tiers only. No new paid service, no API key besides `CLAUDE_CODE_OAUTH_TOKEN` and the Cloudflare token.
- Claude never merges and never pushes to `main` once the ruleset exists (Task 5). All work lands through PRs.
- Footer copy, exact: `delta isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.`
- Hooks block with exit code 2 and a message on stderr that says what was blocked and the route to approval.

## Review Focus

1. **Gate bypass through command wrappers:** `npx wrangler deploy`, `pnpm exec wrangler deploy`, `bash -c "wrangler deploy"` and `cd apps/web && wrangler deploy` must all be blocked without `RELEASE_APPROVAL`. Tests in Task 2.
2. **Push to `main` in any form:** `git push origin main`, `git push origin HEAD:main`, `git push -f origin main`, and a bare `git push` while the current branch is `main` are all blocked. Tests in Task 2.
3. **Absolute vs relative paths:** Claude passes absolute `file_path` values. Protected-path checks must match both `/abs/repo/pnpm-lock.yaml` and `pnpm-lock.yaml`. Tests in Task 2.
4. **Malformed hook input fails closed:** invalid JSON on stdin makes guard hooks exit 2 (block), never exit 0. Tests in Task 2.
5. **Draft and fork PRs:** Claude review skips drafts. A run with no secrets must fail with a readable message, not pass silently. This is checked by hand in Task 6, because workflow behavior isn't unit-testable here.

---

### Task 1: Workspace, verify pipeline and hello page

**Files:**

- Create: `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `.nvmrc`, `.gitignore`, `.editorconfig`, `tsconfig.base.json`, `eslint.config.js`, `prettier.config.js`, `vitest.workspace.ts`
- Create: `apps/web/{package.json,index.html,vite.config.ts,tsconfig.json,wrangler.jsonc}`, `apps/web/src/{main.tsx,App.tsx,App.test.tsx}`

**Interfaces:**

- Produces: root scripts `pnpm verify` (typecheck → lint → test → build, exits non-zero on any failure), `pnpm test`, `pnpm lint`, `pnpm format`. `apps/web` scripts `dev`, `build` (output `apps/web/dist`), `typecheck`, `test`. A Worker named `delta` serving `apps/web/dist` as static assets.

- [ ] **Step 1: Root workspace.** `pnpm-workspace.yaml` lists `apps/*` and `packages/*`. Root `package.json` is `"private": true`, with `packageManager` (current pnpm 10.x) and `engines.node: ">=22"`. Scripts: `verify` = `pnpm -r typecheck && pnpm lint && pnpm test && pnpm -r build`. `.npmrc` = `registry=https://registry.npmjs.org/`. `.gitignore` covers `node_modules`, `dist`, `.wrangler`, `.dev.vars*`, `.env*`, `.claude/state/`, `coverage`.
- [ ] **Step 2: Write the failing test** `apps/web/src/App.test.tsx`:

```tsx
it("renders the product name and the Riot legal footer", () => {
  render(<App />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("delta");
  expect(screen.getByRole("contentinfo")).toHaveTextContent("isn't endorsed by Riot Games");
});
```

- [ ] **Step 3: Run it.** `pnpm --filter web test`. Expected: FAIL (no `App`).
- [ ] **Step 4: Implement `App(): JSX.Element`** in `apps/web/src/App.tsx`: an `<h1>delta</h1>`, the line "League build calculator. Coming soon.", and a `<footer>` with the exact copy from Global Constraints. Vite + React scaffold; Vitest environment `jsdom`.
- [ ] **Step 5: Wrangler config** `apps/web/wrangler.jsonc`: `name: "delta"`, `compatibility_date` = today, `assets: { directory: "./dist", not_found_handling: "single-page-application" }`, `preview_urls: true`. No `main` script (assets only).
- [ ] **Step 6: Verify.** `pnpm install && pnpm verify`. Expected: exit 0, 1 test passing, `apps/web/dist/index.html` exists. `pnpm --filter web exec wrangler dev` serves the page on localhost.
- [ ] **Step 7: Commit** on branch `foundation`: `chore: add pnpm workspace, verify pipeline and hello page`.

### Task 2: Guardrail hooks

**Files:**

- Create: `.claude/hooks/lib.mjs`, `.claude/hooks/guard-files.mjs`, `.claude/hooks/guard-bash.mjs`, `.claude/hooks/format.mjs`
- Create: `.claude/hooks/__tests__/guard-files.test.mjs`, `.claude/hooks/__tests__/guard-bash.test.mjs`
- Create: `.claude/settings.json`
- Modify: `vitest.workspace.ts` (include `.claude/hooks`)

**Interfaces:**

- Consumes: hook stdin JSON `{ tool_name, tool_input: { file_path?, content?, new_string?, edits?, command? }, cwd }`.
- Produces from `lib.mjs`: `readInput(): Promise<object>` (on invalid JSON calls `block("hook input unreadable")`), `block(message: string): never` (writes stderr, exits 2), `repoRelative(path: string, cwd: string): string`.
- `guard-files.mjs` (PreToolUse `Edit|Write|MultiEdit`) blocks:
  - protected paths `packages/data/patches/**`, `pnpm-lock.yaml`, `.dev.vars*`, `.env*`
  - content matching `/sk-ant-[A-Za-z0-9-]{10,}/`, `/-----BEGIN [A-Z ]*PRIVATE KEY-----/`, `/CLOUDFLARE_API_TOKEN\s*=\s*\S+/`
  - while `.claude/state/fix-mode` exists: any `*.test.ts`, `*.test.tsx`, `*.test.mjs` or `evals/**` path
- `guard-bash.mjs` (PreToolUse `Bash`) blocks:
  - `gh pr merge`
  - pushes to `main`
  - unless `process.env.RELEASE_APPROVAL` is non-empty: any command containing `wrangler deploy`, `wrangler rollback`, `wrangler versions deploy` or `gh workflow run release`
- `format.mjs` (PostToolUse `Edit|Write|MultiEdit`) runs `prettier --write` then `eslint --fix` on the edited file if it is `.ts/.tsx/.js/.mjs/.json/.md`. It never blocks: always exit 0, and on tool failure it prints a short note to stderr.

- [ ] **Step 1: Write the failing tests.** A helper `run(script, input, env?)` spawns `node <script>` with JSON on stdin and returns `{ code, stderr }`. Cases (each `expect(code).toBe(2)` with a stderr substring, or `toBe(0)`):
  - guard-files blocks: `/repo/pnpm-lock.yaml` and `pnpm-lock.yaml` (cwd `/repo`), `packages/data/patches/16.24.1.json`, `.dev.vars`, a Write whose `content` holds `sk-ant-abcdefghijklmnop`, a MultiEdit whose `edits[1].new_string` holds a private key header, `apps/web/src/App.test.tsx` when a temp-dir fix-mode marker exists.
  - guard-files allows: `apps/web/src/App.tsx`, and `App.test.tsx` when there's no marker.
  - guard-bash blocks: `gh pr merge 3 --squash`, `git push origin main`, `git push origin HEAD:main`, `git push -f origin main`, bare `git push` with the current branch stubbed to `main`, and without `RELEASE_APPROVAL` all of `npx wrangler deploy`, `pnpm exec wrangler deploy`, `bash -c "wrangler deploy"`, `cd apps/web && wrangler rollback`, `wrangler versions deploy`, `gh workflow run release.yml`.
  - guard-bash allows: `git push origin foundation`, `wrangler versions upload`, `pnpm verify`, and `wrangler deploy` with `RELEASE_APPROVAL=yes`.
  - both block invalid JSON stdin with exit 2.
- [ ] **Step 2: Run them.** `pnpm test`. Expected: FAIL (scripts missing).
- [ ] **Step 3: Implement the three scripts and `lib.mjs`** to the Interfaces above. Bare `git push`: when the command has no refspec, read the current branch with `git rev-parse --abbrev-ref HEAD` in `cwd`. Allow tests to override it through env `DELTA_HOOK_BRANCH`. Each block message names the rule and the route, for example "Production deploys need approval: run the Release workflow and approve the `production` environment, or start the session with RELEASE_APPROVAL set." Add a one-line comment in `guard-bash.mjs`: `// shortcut: substring match, not a parser; the hard gate is the GitHub production environment`.
- [ ] **Step 4: Run them.** `pnpm test`. Expected: all hook tests PASS.
- [ ] **Step 5: Register in `.claude/settings.json`:**
  - Hooks with commands `node "$CLAUDE_PROJECT_DIR"/.claude/hooks/<script>.mjs`.
  - `permissions.allow`: `Bash(pnpm:*)`, `Bash(git status:*)`, `Bash(git diff:*)`, `Bash(git log:*)`, `Bash(git add:*)`, `Bash(git commit:*)`, `Bash(git switch:*)`, `Bash(gh pr view:*)`, `Bash(gh pr create:*)`.
  - `permissions.deny`: `Bash(gh pr merge:*)`, `Read(./.dev.vars*)`, `Read(./.env*)`.
- [ ] **Step 6: Verify.** `pnpm verify` exit 0. Manually in a Claude Code session in the repo, ask for `wrangler deploy`. Expected: blocked, with the approval message.
- [ ] **Step 7: Commit:** `feat(sdlc): add guardrail hooks for protected files, secrets, fix mode, merges and production`.

### Task 3: CLAUDE.md, REVIEW.md, intent template and workflow skills

**Files:**

- Create: `CLAUDE.md`, `REVIEW.md`, `CODEOWNERS`, `intent/TEMPLATE.md`
- Create: `.claude/skills/intent/SKILL.md`, `.claude/skills/spec/SKILL.md`, `.claude/skills/fix/SKILL.md`

**Interfaces:**

- Consumes: `pnpm verify` and `pnpm e2e` names (e2e arrives with feature 001; list it as "added in 001"), the hook rules from Task 2.
- Produces:
  - the artifact chain convention `intent/NNN-<slug>/{intent.md,spec.md,plan.md}`, with a 3-digit sequence
  - the review tally contract used by Task 4: the review's final comment ends with a line exactly `Review tally: Important=<n> Nit=<m>`
  - the fix-mode marker path `.claude/state/fix-mode`

- [ ] **Step 1: `CLAUDE.md`, under one page,** with sections:
  - **Commands:** `pnpm install`, `pnpm verify`, `pnpm --filter web dev`.
  - **Verification:** `pnpm verify` must end with exit 0 and "Tests N passed". Done means pasting that output. Fix the code, not the test.
  - **Conventions:** TypeScript strict; no personal info (public repo); conventional commits with the Co-Authored-By trailer.
  - **Architecture:** the §5a layout in 6 lines, and the rule that `engine` stays pure.
  - **The loop:** start in plan mode from `spec.md`; commit `plan.md`; keep it in sync in the same PR; `claude --worktree <name>` for parallel work, 2–3 sessions.
  - **Auto mode:** OK when the spec is tight, the blast radius is small and tests cover it.
  - **Things Claude gets wrong:** empty list with the rule "add a line after the same mistake twice".
- [ ] **Step 2: `REVIEW.md`** (design §8 Deploy):
  - Passes: 1 bugs and logic, 2 security, 3 compliance with the PR's `intent/*/spec.md` and `plan.md`, and with `CLAUDE.md`.
  - **Important** = would ship a wrong number, a security hole, or a spec/plan departure not reflected in `plan.md`. **Nit** = everything else.
  - At most 5 nits; summarize the rest as a count.
  - Skip `pnpm-lock.yaml`, `packages/data/patches/**`, and anything lint or typecheck already enforces.
  - End with the exact tally line.
- [ ] **Step 3: `intent/TEMPLATE.md`** with the five sections (Problem, Proposed outcome, Affected users and systems, Constraints, Open questions) and a `Status:` line. `CODEOWNERS`: `* @abustamantem06`. This is the public GitHub handle, which is already visible on the repo, so it doesn't count as new personal info.
- [ ] **Step 4: Skills.** Each `SKILL.md` has `name` and a `description` that says when it triggers.
  - `intent`: interview the originator (≤ 5 questions), write `intent/NNN-<slug>/intent.md` from the template on branch `intent/NNN-<slug>`, open a PR titled `intent: NNN <title>`. Merging = accepted.
  - `spec`: given an accepted intent, write `spec.md` next to it (behavior, UI states, exact values, eval cases, out of scope), flag conflicts with `CLAUDE.md` or the design, open a PR `spec: NNN`. Merging = approved.
  - `fix`: create `.claude/state/fix-mode`, write the failing test, commit it, confirm it fails for the expected reason, fix the code, run `pnpm verify`, delete the marker.
- [ ] **Step 5: Verify.** `pnpm verify` exit 0 (Prettier passes on markdown). In a Claude Code session, `/intent` and `/fix` appear in the skill list.
- [ ] **Step 6: Commit:** `docs(sdlc): add CLAUDE.md, REVIEW.md, intent template and intent/spec/fix skills`.

### Task 4: CI, Claude review and release workflows

**Files:**

- Create: `.github/workflows/ci.yml`, `.github/workflows/claude-review.yml`, `.github/workflows/claude.yml`, `.github/workflows/release.yml`

**Interfaces:**

- Consumes: `pnpm verify`; the tally line from Task 3; secrets `CLAUDE_CODE_OAUTH_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- Produces: required check names **`verify`** and **`claude-review`** (Task 5 references these exact names), and the release workflow named **`Release`** with input `action: deploy | rollback`.

- [ ] **Step 1: `ci.yml`.** On `pull_request` and `push` to `main`, job `verify`:
  - checkout, pnpm setup, Node 22 with pnpm cache, `pnpm install --frozen-lockfile`, `pnpm verify 2>&1 | tee verify.log`, then actionlint on `.github/workflows`.
  - Step `if: failure() && github.event_name == 'pull_request'`: `claude-code-action@v1` with `claude_code_oauth_token`, prompt "Read verify.log. Post one PR comment: the failing step, the likely cause in 2 sentences, the file to look at. Do not change files.", and `claude_args: --allowedTools Read`.
- [ ] **Step 2: `claude-review.yml`.** Job `claude-review`, on `pull_request` types `opened, synchronize, ready_for_review, reopened`, `if: github.event.pull_request.draft == false`.
  - Permissions: `contents: read`, `pull-requests: write`, `id-token: write`.
  - Fail early with a readable message when `CLAUDE_CODE_OAUTH_TOKEN` is empty (this happens for fork PRs).
  - Run `claude-code-action@v1` with the prompt "Review this PR following REVIEW.md. Post inline comments for findings and one summary comment ending with the tally line." Also have Claude write the tally line to `$RUNNER_TEMP/tally.txt`, with Write allowed only for that path.
  - Final step: parse `Important=<n>` from `tally.txt`. Fail the job if the file is missing or n > 0.
- [ ] **Step 3: `claude.yml`.** On `issue_comment` and `pull_request_review_comment` containing `@claude`, standard `claude-code-action@v1` with the OAuth token. The action's default write-access check stays on.
- [ ] **Step 4: `release.yml`.**
  - Name `Release`. `workflow_dispatch` with input `action` (choice `deploy`, `rollback`) and a `reason` string. Job `environment: production`.
  - Steps: install, `pnpm --filter web build`, then `wrangler deploy` or `wrangler rollback` (non-interactive, with `reason` as the message), using `cloudflare/wrangler-action` or `pnpm exec wrangler` with the Cloudflare secrets. Print the production URL.
- [ ] **Step 5: Verify.** `pnpm verify` exit 0. `actionlint` (if installed locally, or wait for it in CI) reports no errors.
- [ ] **Step 6: Commit:** `ci: add verify, Claude review, @claude and gated release workflows`.

### Task 5: Accounts, secrets and gates (maintainer does these; Claude guides)

These steps need the maintainer's accounts. Claude writes `docs/setup.md` with the exact clicks and checks each result where it can. Nothing personal goes in that file.

**Files:**

- Create: `docs/setup.md`

**Interfaces:**

- Consumes: check names `verify` and `claude-review`, environment `production`, Worker `delta`.
- Produces: a working preview URL comment on PRs, required checks on `main`, and the `production` approval gate.

- [ ] **Step 1: Claude in GitHub.** In Claude Code, run `/install-github-app` for `abustamantem06/delta`. This installs the Claude GitHub App and stores `CLAUDE_CODE_OAUTH_TOKEN`. If it offers an API key, choose the subscription token (`claude setup-token`).
- [ ] **Step 2: Cloudflare.**
  - Create a free account and an API token from the "Edit Cloudflare Workers" template.
  - Add repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
  - In Workers & Pages, import the repo with Workers Builds:
    - root `apps/web`
    - build command `pnpm install --frozen-lockfile && pnpm build`
    - **deploy command for all branches: `npx wrangler versions upload`**. Production deploys happen only through `Release`.
- [ ] **Step 3: GitHub gates.**
  - Settings → Environments → `production`: required reviewer = the maintainer; deployment branches = `main` only.
  - Settings → Rules → new ruleset on `main`: require a PR, require status checks `verify` and `claude-review`, require conversation resolution, block force pushes and deletions, no bypass list.
- [ ] **Step 4: Verify.** The repo shows the 3 secrets (names only), the `production` environment with a reviewer, and the active ruleset. Optional: `brew install gh && gh auth login`, used by the `babysit-pr` skill later.
- [ ] **Step 5: Commit** `docs/setup.md` on `foundation`: `docs: add one-time setup guide`.

### Task 6: Prove the pipe

**Files:** none new. This task is the end-to-end check.

- [ ] **Step 1:** Push `foundation` and open PR "Foundation" with `gh pr create` or the web UI. Expected:
  - `verify` passes
  - the Cloudflare comment shows a preview URL that serves the hello page
  - `claude-review` posts a summary with the tally line and passes with Important=0, or Claude fixes the findings via `@claude`
- [ ] **Step 2:** Draft check. Convert the PR to draft, push an empty commit, and confirm `claude-review` is skipped. Mark it ready again.
- [ ] **Step 3:** The maintainer merges. Claude must not, and the hook blocks it.
- [ ] **Step 4:** The maintainer runs **Release** (`action=deploy`, reason "first release"). The job waits for approval, the maintainer approves, and it deploys. `curl -s https://delta.<account-subdomain>.workers.dev | grep -c "isn't endorsed by Riot Games"` prints `1`.
- [ ] **Step 5:** Rollback rehearsal. Run **Release** with `action=rollback`, approve, and confirm the command succeeds. Then run `deploy` again so production is on the latest version.
- [ ] **Step 6:** In a local Claude Code session, ask Claude to run `wrangler deploy`. Expected: blocked by `guard-bash.mjs` with the approval message. Paste that output into the PR conversation as evidence.

**Done when:** the hello page is live in production, it got there only through PR → review → human merge → approved release, and rollback has been rehearsed. Next: feature 001 enters the loop with `/spec` on `intent/001-build-calculator/intent.md`.
