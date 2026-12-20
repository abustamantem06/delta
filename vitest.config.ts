import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "apps/*",
      {
        test: {
          name: "hooks",
          include: [".claude/hooks/__tests__/*.test.mjs", ".github/scripts/__tests__/*.test.mjs"],
        },
      },
    ],
  },
});
