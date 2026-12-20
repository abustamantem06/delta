// Reads `gh pr view --json comments` on stdin. Usage: review-tally.mjs <run-start-ISO>
// Passes (exit 0) only when Claude's latest tally from this run has Important=0.
const CLAUDE_LOGINS = new Set(["claude", "claude[bot]"]);
const start = process.argv[2] ?? "";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const comments = JSON.parse(raw).comments ?? [];

const tallies = comments
  .filter((c) => CLAUDE_LOGINS.has(c.author?.login) && c.createdAt >= start)
  .map((c) => c.body?.match(/Review tally: Important=(\d+) Nit=(\d+)/))
  .filter(Boolean);

const last = tallies.at(-1);
if (!last) {
  console.error("No review tally from Claude found for this run.");
  process.exit(1);
}
console.log(last[0]);
if (Number(last[1]) > 0) {
  console.error(`Claude review found ${last[1]} Important finding(s).`);
  process.exit(1);
}
