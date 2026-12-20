# Review rules

Claude reviews every PR with these passes, in order.

1. **Bugs and logic:** wrong results, broken edge cases, wrong numbers, unhandled states.
2. **Security:** unsafe input handling, secrets, dependency risks, anything that trusts the URL or user input.
3. **Compliance:** the diff matches the PR's `intent/*/spec.md` and `plan.md`, and follows `CLAUDE.md`. A departure from `plan.md` that `plan.md` doesn't record is a finding.

4. **Guardrails:** any change to `.github/workflows/**`, `.claude/**`, `REVIEW.md` or `CODEOWNERS` is Important unless the PR's `plan.md` names that change.

## Severity

- **Important:** would ship a wrong number, a security hole, or an unrecorded departure from the spec or plan.
- **Nit:** everything else. Report at most 5 nits; summarize the rest as a count.

## Skip

- `pnpm-lock.yaml`, `packages/data/patches/**`
- Anything lint, typecheck or Prettier already enforces

## Output

Post findings as inline comments, then one summary comment. The summary's last line is exactly:

`Review tally: Important=<n> Nit=<m>`
