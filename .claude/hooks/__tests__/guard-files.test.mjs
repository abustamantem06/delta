import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { run } from "./run.mjs";

const repo = "/repo";
const write = (file_path, content = "ok", cwd = repo) => ({
  tool_name: "Write",
  tool_input: { file_path, content },
  cwd,
});

describe("guard-files", () => {
  it.each([
    ["/repo/pnpm-lock.yaml"],
    ["pnpm-lock.yaml"],
    ["/repo/packages/data/patches/16.24.1.json"],
    ["/repo/.dev.vars"],
    ["/repo/.env.local"],
  ])("blocks protected path %s", (p) => {
    const { code, stderr } = run("guard-files.mjs", write(p));
    expect(code).toBe(2);
    expect(stderr).toMatch(/protected/i);
  });

  it("blocks a Write whose content holds an Anthropic key", () => {
    const { code, stderr } = run(
      "guard-files.mjs",
      write("/repo/apps/web/src/x.ts", "const k = 'sk-ant-abcdefghijklmnop'"),
    );
    expect(code).toBe(2);
    expect(stderr).toMatch(/secret/i);
  });

  it("blocks a MultiEdit whose second edit holds a private key header", () => {
    const { code, stderr } = run("guard-files.mjs", {
      tool_name: "MultiEdit",
      tool_input: {
        file_path: "/repo/apps/web/src/x.ts",
        edits: [
          { old_string: "a", new_string: "b" },
          { old_string: "c", new_string: "-----BEGIN RSA PRIVATE KEY-----" },
        ],
      },
      cwd: repo,
    });
    expect(code).toBe(2);
    expect(stderr).toMatch(/secret/i);
  });

  it("blocks a Cloudflare token assignment in an Edit", () => {
    const { code } = run("guard-files.mjs", {
      tool_name: "Edit",
      tool_input: {
        file_path: "/repo/README.md",
        old_string: "x",
        new_string: "CLOUDFLARE_API_TOKEN=abc123",
      },
      cwd: repo,
    });
    expect(code).toBe(2);
  });

  it("allows an ordinary source file", () => {
    expect(run("guard-files.mjs", write("/repo/apps/web/src/App.tsx")).code).toBe(0);
  });

  describe("fix mode", () => {
    const withMarker = () => {
      const dir = mkdtempSync(path.join(tmpdir(), "delta-hook-"));
      mkdirSync(path.join(dir, ".claude/state"), { recursive: true });
      writeFileSync(path.join(dir, ".claude/state/fix-mode"), "");
      return dir;
    };

    it("blocks test files while the marker exists", () => {
      const dir = withMarker();
      const { code, stderr } = run(
        "guard-files.mjs",
        write(path.join(dir, "apps/web/src/App.test.tsx"), "x", dir),
      );
      expect(code).toBe(2);
      expect(stderr).toMatch(/fix mode/i);
    });

    it("blocks eval files while the marker exists", () => {
      const dir = withMarker();
      expect(
        run("guard-files.mjs", write(path.join(dir, "evals/engine/a.json"), "{}", dir)).code,
      ).toBe(2);
    });

    it("allows test files when there is no marker", () => {
      const dir = mkdtempSync(path.join(tmpdir(), "delta-hook-"));
      expect(
        run("guard-files.mjs", write(path.join(dir, "apps/web/src/App.test.tsx"), "x", dir)).code,
      ).toBe(0);
    });
  });

  it("blocks unreadable input", () => {
    expect(run("guard-files.mjs", "{not json").code).toBe(2);
  });
});
