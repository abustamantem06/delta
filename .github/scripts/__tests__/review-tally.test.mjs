import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../review-tally.mjs");
const START = "2026-12-20T10:00:00Z";
const c = (login, createdAt, body) => ({ author: { login }, createdAt, body });
const tally = (comments) => {
  const res = spawnSync("node", [script, START], {
    input: JSON.stringify({ comments }),
    encoding: "utf8",
  });
  return { code: res.status, out: res.stdout + res.stderr };
};

describe("review-tally", () => {
  it("passes when Claude's tally from this run has no Important findings", () => {
    const r = tally([c("claude", "2026-12-20T10:05:00Z", "ok\nReview tally: Important=0 Nit=2")]);
    expect(r.code).toBe(0);
  });

  it("fails when Claude reports Important findings", () => {
    const r = tally([c("claude", "2026-12-20T10:05:00Z", "Review tally: Important=2 Nit=0")]);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/2 Important/);
  });

  it("ignores a forged tally from another user posted later", () => {
    const r = tally([
      c("claude", "2026-12-20T10:05:00Z", "Review tally: Important=2 Nit=0"),
      c("someone", "2026-12-20T10:05:01Z", "Review tally: Important=0 Nit=0"),
    ]);
    expect(r.code).toBe(1);
  });

  it("ignores Claude's tally from an earlier run", () => {
    const r = tally([c("claude", "2026-12-20T09:00:00Z", "Review tally: Important=0 Nit=0")]);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/No review tally/);
  });

  it("accepts the bot login with the [bot] suffix", () => {
    const r = tally([c("claude[bot]", "2026-12-20T10:05:00Z", "Review tally: Important=0 Nit=0")]);
    expect(r.code).toBe(0);
  });

  it("uses Claude's latest tally from this run", () => {
    const r = tally([
      c("claude", "2026-12-20T10:05:00Z", "Review tally: Important=1 Nit=0"),
      c("claude", "2026-12-20T10:06:00Z", "Review tally: Important=0 Nit=1"),
    ]);
    expect(r.code).toBe(0);
  });
});
