import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

// Run from the repo root:
//   pnpm exec playwright test -c e2e/playwright.config.ts
// Each spec serves its app's built `out/` itself (e2e/support/play.ts, serveApp), so build first.
// The config is in e2e/, the tests are found from the repo root.
const root = resolve(import.meta.dirname, "..");

export default defineConfig({
  testDir: root,
  testMatch: ["e2e/*.spec.ts", "*-app/e2e/**/*.spec.ts"],
  // The smoke template lives in e2e/templates/ and is a copy source, never a test.
  testIgnore: ["**/node_modules/**", "e2e/templates/**"],
  outputDir: resolve(import.meta.dirname, "test-results"),
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  reporter: [["list"]],
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    // Phone size from the design brief (390x844); keys still drive every test.
    viewport: { width: 390, height: 844 },
    trace: "off",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
