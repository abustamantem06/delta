import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const hooksDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function run(script, input, env = {}) {
  const stdin = typeof input === "string" ? input : JSON.stringify(input);
  const res = spawnSync("node", [path.join(hooksDir, script)], {
    input: stdin,
    encoding: "utf8",
    env: { ...process.env, RELEASE_APPROVAL: "", CLAUDE_PROJECT_DIR: "", ...env },
  });
  return { code: res.status, stderr: res.stderr, stdout: res.stdout };
}
