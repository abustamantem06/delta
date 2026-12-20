// PreToolUse Bash: no merging, no pushing to main, production needs approval.
// shortcut: substring match, not a parser; the hard gate is the GitHub production environment
import { execFileSync } from "node:child_process";
import { block, readInput } from "./lib.mjs";

const input = await readInput();
const cmd = String(input.tool_input?.command ?? "");

if (/\bgh\s+pr\s+merge\b/.test(cmd)) {
  block("Blocked: Claude never merges. The maintainer merges PRs after review.");
}

function currentBranch() {
  if (process.env.DELTA_HOOK_BRANCH) return process.env.DELTA_HOOK_BRANCH;
  try {
    return execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
      cwd: input.cwd,
      encoding: "utf8",
    }).trim();
  } catch {
    return "";
  }
}

for (const push of cmd.matchAll(/\bgit\s+push\b([^;&|]*)/g)) {
  const args = push[1]
    .trim()
    .split(/\s+/)
    .filter((a) => a && !a.startsWith("-"));
  const dest = (ref) => ref.split(":").pop().replace(/^\+/, "");
  const isMain = (d) =>
    /(^|\/)main$/.test(d) || ((d === "HEAD" || d === "@") && currentBranch() === "main");
  const targetsMain = args.slice(1).some((ref) => isMain(dest(ref)));
  const bareOnMain = args.length <= 1 && currentBranch() === "main";
  if (targetsMain || bareOnMain) {
    block("Blocked: pushing to main is not allowed. Push a branch and open a PR.");
  }
}

const PRODUCTION =
  /\bwrangler\s+(deploy|rollback|versions\s+deploy)\b|\bgh\s+workflow\s+run\s+release/i;
if (PRODUCTION.test(cmd) && !process.env.RELEASE_APPROVAL) {
  block(
    "Blocked: production deploys and rollbacks need approval. Run the Release workflow and have the maintainer approve the `production` environment, or start the session with RELEASE_APPROVAL set.",
  );
}
