# One-time setup

The maintainer does these steps once. They connect the repo to Claude, Cloudflare and GitHub's gates. Each step ends with a check.

## 1. Claude in GitHub

1. In a Claude Code session inside this repo, run `/install-github-app` and pick this repository.
2. When asked how to authenticate, choose the **Claude subscription** (it runs `claude setup-token` and stores `CLAUDE_CODE_OAUTH_TOKEN` as a repo secret). Do not use an API key.

Check: Settings → Secrets and variables → Actions lists `CLAUDE_CODE_OAUTH_TOKEN`, and the Claude GitHub App appears under Settings → GitHub Apps.

## 2. Cloudflare

1. Create a free Cloudflare account. Under Workers & Pages, make sure your `workers.dev` subdomain is enabled.
2. My Profile → API Tokens → Create token → **Custom token**: permission Account → Workers Scripts → Edit, account resources limited to your one account. Copy the token.
3. Copy your **Account ID** (Workers & Pages overview, right sidebar).
4. Do this after creating the `production` environment in step 3. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as **environment secrets on `production`**, not as repository secrets. Repository secrets can be read by a workflow on any branch, which would get around the approval gate.
5. Workers & Pages → Create → Import a repository → this repo. Settings:
   - Project name: `delta` (must match `apps/web/wrangler.jsonc`)
   - Root directory: `/`
   - Build command: `pnpm install --frozen-lockfile && pnpm --filter web build`
   - Deploy command: `cd apps/web && npx wrangler versions upload`
   - Non-production branch deploy command: `cd apps/web && npx wrangler versions upload`
   - Builds for non-production branches: enabled
   - Build variables: `NODE_VERSION` = `22.24.0` and `PNPM_VERSION` = `10.6.5` (must match `packageManager` in `package.json`; the build image has no pnpm preset otherwise)
   - API token: **Create new token** and let Cloudflare generate it. This is the build's own token; never reuse the `delta-release` token from step 2.

   Both deploy commands only **upload** a version with a preview URL. Production changes go through the **Release** workflow. Known limit: Workers Builds runs branch code with its own Cloudflare build token, so this holds for honest code; the PR review and the maintainer's merge are the backstop.

Check: Settings → Environments → `production` lists both secrets, Settings → Secrets → Actions does not, and a build of a branch that contains `apps/web` finishes. Builds of `main` fail until the Foundation PR is merged; that's expected. Success looks like a Cloudflare comment on the PR with a working preview link.

If a build fails with `No preset version installed for command pnpm`, the `PNPM_VERSION` variable is missing or doesn't match `packageManager`. If the settings say the build API token is unavailable, create a new one under Settings → Build → API token.

## 3. GitHub gates

1. Settings → Environments → New environment `production`:
   - Required reviewers: the maintainer
   - Deployment branches and tags: selected branches → `main`
2. Settings → Rules → Rulesets → New branch ruleset:
   - Name `main`, enforcement **Active**, target the default branch
   - Restrict deletions, Block force pushes
   - Require a pull request before merging (0 approvals: GitHub doesn't let you approve your own PR, so the gate is the maintainer's merge)
   - Require conversation resolution
   - Require status checks: `verify` and `claude-review`
   - No bypass list

Check: Settings shows the active ruleset and the `production` environment with a required reviewer.

## 4. The first merge needs one logged bypass

`claude-code-action` only runs a workflow whose content matches the copy on `main`, so the PR that first adds `claude-review.yml` can never pass its own `claude-review` check. Merge that one PR like this:

1. Paste a review into the PR by hand (for example a local whole-branch review), so the PR still shows one.
2. Ruleset `main` → Bypass list → add **Repository admin**, **For pull requests only**.
3. Merge with **Merge without waiting for requirements to be met (bypass rules)**. GitHub records the bypass on the PR.
4. Remove the bypass entry right away.

The same thing happens on any later PR that edits `claude-review.yml`. That's intended: changing the reviewer needs the maintainer, using the same logged bypass.

## 5. Optional: GitHub CLI

`brew install gh && gh auth login` (personal account). Claude uses it to open PRs and, later, to babysit them.

## After setup

Follow Task 6 of `docs/superpowers/plans/2026-12-19-foundation.md`: open the Foundation PR, watch CI, the preview URL and Claude's review, merge, then run **Release**.
