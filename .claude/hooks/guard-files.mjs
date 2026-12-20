// PreToolUse Edit|Write|MultiEdit: protected paths, secrets, and the fix-mode test lock.
import { existsSync } from "node:fs";
import path from "node:path";
import { block, readInput, repoRelative } from "./lib.mjs";

const PROTECTED = [
  [
    /^packages\/data\/patches\//,
    "generated game data: change it with `pnpm data:build` or overrides.json",
  ],
  [/^pnpm-lock\.yaml$/, "the lockfile: change dependencies with pnpm commands"],
  [/(^|\/)\.dev\.vars/, "local secrets"],
  [/(^|\/)\.env/, "local secrets"],
];
const SECRETS = [
  /sk-ant-[A-Za-z0-9_-]{10,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /CLOUDFLARE_API_TOKEN\s*=\s*\S+/,
];
const FIX_LOCKED = [/\.test\.(ts|tsx|mjs)$/, /^evals\//];
// Guardrails and review rules: editing them is allowed, but only with the maintainer watching.
const ASK = [/^\.github\/workflows\//, /^\.claude\//, /^REVIEW\.md$/, /^CODEOWNERS$/];

const input = await readInput();
const { file_path, content, new_string, edits } = input.tool_input ?? {};
// Resolve against the project root: input.cwd follows Claude's `cd` into subfolders.
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const rel = file_path ? repoRelative(file_path, root) : "";

for (const [re, what] of PROTECTED) {
  if (re.test(rel)) block(`Blocked: ${rel} is protected (${what}).`);
}

const text = [content, new_string, ...(edits ?? []).map((e) => e.new_string)]
  .filter(Boolean)
  .join("\n");
if (SECRETS.some((re) => re.test(text))) {
  block(
    `Blocked: the change to ${rel} looks like it contains a secret. Keep secrets in GitHub or Cloudflare secrets, never in files.`,
  );
}

if (
  existsSync(path.join(root, ".claude/state/fix-mode")) &&
  FIX_LOCKED.some((re) => re.test(rel))
) {
  block(
    `Blocked: fix mode is on, so tests and evals are locked (${rel}). Fix the code, not the test. Delete .claude/state/fix-mode when the fix is done.`,
  );
}

if (ASK.some((re) => re.test(rel))) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "ask",
        permissionDecisionReason: `${rel} is a guardrail or review rule. The maintainer confirms changes to it.`,
      },
    }),
  );
}
