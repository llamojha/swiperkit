import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/*/src/**/*.test.{ts,tsx}",
      "packages/*/test/**/*.test.{ts,tsx}",
    ],
    environment: "node",
    // UI component tests run in a DOM; everything else stays in Node.
    environmentMatchGlobs: [["packages/ui/**", "jsdom"]],
  },
});
