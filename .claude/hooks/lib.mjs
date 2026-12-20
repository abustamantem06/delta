import path from "node:path";

export function block(message) {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

export async function readInput() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  try {
    const input = JSON.parse(raw);
    if (!input || typeof input !== "object") throw new Error("not an object");
    return input;
  } catch {
    // Fail closed: a guard that cannot read its input must not wave the call through.
    block("Blocked: hook input unreadable, so the guard cannot check this call.");
  }
}

export function repoRelative(file, cwd) {
  const abs = path.isAbsolute(file) ? file : path.join(cwd ?? process.cwd(), file);
  return path
    .relative(cwd ?? process.cwd(), abs)
    .split(path.sep)
    .join("/");
}
