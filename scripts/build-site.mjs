#!/usr/bin/env node
// Builds every app under its own path and assembles one static site in dist/site/ (ADR 0001, "Hosting").
// Usage: node scripts/build-site.mjs        (root package.json script: "build:site")
// Node built-ins only. Fails with a non-zero exit code if any app build fails.
//
// Each app's `out/` is rebuilt with SWIPERKIT_BASE_PATH set, so it no longer serves at "/".
// `pnpm test:e2e` rebuilds every app without the variable first (root script build:apps).
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * THE app list. Add a generated app here: `dir` is its folder at the repo root, `path` its URL segment
 * (lowercase letters, digits, hyphens). The landing page (site/index.html) needs a matching card.
 */
export const APPS = [
  { dir: "foodsense-app", path: "foodsense" },
  { dir: "traveltaste-app", path: "traveltaste" },
  { dir: "recycle-app", path: "which-bin" },
  { dir: "launch-week-app", path: "launch-week" },
];

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const siteOut = join(root, "dist", "site");
const PATH_PATTERN = /^[a-z0-9-]+$/;

function fail(message) {
  console.error(`\nbuild-site: ${message}`);
  process.exit(1);
}

const started = Date.now();
rmSync(siteOut, { recursive: true, force: true });
mkdirSync(siteOut, { recursive: true });

for (const app of APPS) {
  if (!PATH_PATTERN.test(app.path)) fail(`"${app.path}" is not a valid path segment (lowercase letters, digits, hyphens).`);
  const appDir = join(root, app.dir);
  if (!existsSync(join(appDir, "package.json"))) fail(`${app.dir}/ has no package.json.`);

  const appStarted = Date.now();
  console.log(`\n> ${app.dir} -> /${app.path}/`);
  const result = spawnSync("pnpm", ["build"], {
    cwd: appDir,
    stdio: "inherit",
    env: { ...process.env, SWIPERKIT_BASE_PATH: `/${app.path}` },
  });
  if (result.error) fail(`could not run pnpm for ${app.dir}: ${result.error.message}`);
  if (result.status !== 0) fail(`the ${app.dir} build failed (exit ${result.status ?? result.signal}).`);

  const out = join(appDir, "out");
  if (!existsSync(join(out, "index.html"))) fail(`${app.dir}/out/index.html is missing after the build.`);
  cpSync(out, join(siteOut, app.path), { recursive: true });
  console.log(`  done in ${((Date.now() - appStarted) / 1000).toFixed(1)}s`);
}

// Landing page, its stylesheet and the 404 page.
const siteSrc = join(root, "site");
for (const file of ["index.html", "site.css", "404.html"]) {
  if (!existsSync(join(siteSrc, file))) fail(`site/${file} is missing.`);
  cpSync(join(siteSrc, file), join(siteOut, file));
}

console.log(`\nSite written to dist/site/ (${APPS.length} apps) in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
