import { describe, expect, it } from "vitest";
import { run } from "./run.mjs";

const bash = (command) => ({ tool_name: "Bash", tool_input: { command }, cwd: "/repo" });
const branch = (name) => ({ DELTA_HOOK_BRANCH: name });

describe("guard-bash", () => {
  it("blocks merging PRs", () => {
    const { code, stderr } = run("guard-bash.mjs", bash("gh pr merge 3 --squash"), branch("x"));
    expect(code).toBe(2);
    expect(stderr).toMatch(/merge/i);
  });

  it.each([
    ["git push origin main"],
    ["git push origin HEAD:main"],
    ["git push -f origin main"],
    ["git push --force-with-lease origin main"],
    ["git push origin +main"],
    ["git push origin HEAD:refs/heads/main"],
  ])("blocks push to main: %s", (cmd) => {
    const { code, stderr } = run("guard-bash.mjs", bash(cmd), branch("foundation"));
    expect(code).toBe(2);
    expect(stderr).toMatch(/main/);
  });

  it("blocks a bare git push while on main", () => {
    expect(run("guard-bash.mjs", bash("git push"), branch("main")).code).toBe(2);
  });

  it.each([["git push origin HEAD"], ["git push -u origin HEAD"], ["git push origin @"]])(
    "blocks %s while on main",
    (cmd) => {
      expect(run("guard-bash.mjs", bash(cmd), branch("main")).code).toBe(2);
    },
  );

  it("allows git push -u origin HEAD on a feature branch", () => {
    expect(run("guard-bash.mjs", bash("git push -u origin HEAD"), branch("foundation")).code).toBe(
      0,
    );
  });

  it("allows pushing a feature branch", () => {
    expect(
      run("guard-bash.mjs", bash("git push -u origin foundation"), branch("foundation")).code,
    ).toBe(0);
  });

  it("allows a bare git push on a feature branch", () => {
    expect(run("guard-bash.mjs", bash("git push"), branch("foundation")).code).toBe(0);
  });

  it.each([
    ["npx wrangler deploy"],
    ["pnpm exec wrangler deploy"],
    ['bash -c "wrangler deploy"'],
    ["cd apps/web && wrangler rollback"],
    ["wrangler versions deploy"],
    ["gh workflow run release.yml"],
    ["gh workflow run Release -f action=deploy"],
  ])("blocks production command without approval: %s", (cmd) => {
    const { code, stderr } = run("guard-bash.mjs", bash(cmd), branch("x"));
    expect(code).toBe(2);
    expect(stderr).toMatch(/RELEASE_APPROVAL/);
  });

  it("allows a production command with RELEASE_APPROVAL set", () => {
    expect(
      run("guard-bash.mjs", bash("wrangler deploy"), { ...branch("x"), RELEASE_APPROVAL: "yes" })
        .code,
    ).toBe(0);
  });

  it.each([["wrangler versions upload"], ["pnpm verify"], ["git status"]])("allows %s", (cmd) => {
    expect(run("guard-bash.mjs", bash(cmd), branch("x")).code).toBe(0);
  });

  it("blocks unreadable input", () => {
    expect(run("guard-bash.mjs", "").code).toBe(2);
  });
});
