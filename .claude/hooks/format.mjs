// PostToolUse Edit|Write|MultiEdit: format and lint-fix the edited file. Never blocks.
import { spawnSync } from "node:child_process";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
let file;
try {
  file = JSON.parse(raw).tool_input?.file_path;
} catch {
  process.exit(0);
}
if (!file || !/\.(ts|tsx|js|mjs|json|md)$/.test(file)) process.exit(0);

for (const args of [
  ["prettier", "--write", file],
  ["eslint", "--fix", file],
]) {
  if (args[0] === "eslint" && /\.(json|md)$/.test(file)) continue;
  const res = spawnSync("pnpm", ["exec", ...args], { encoding: "utf8" });
  if (res.status !== 0)
    process.stderr.write(`format hook: ${args[0]} reported issues in ${file}\n`);
}
