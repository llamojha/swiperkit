import { defineConfig } from "vitest/config";

// Local config so `pnpm test` in this folder does not pick up the repository root config.
export default defineConfig({
  test: {
    include: ["app.test.ts", "foodsense.test.ts"],
    environment: "node",
  },
});
