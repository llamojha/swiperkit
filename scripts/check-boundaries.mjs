#!/usr/bin/env node
// Enforces the SwiperKit architecture boundary:
//  - packages/* must not import any `*-app` folder
//  - packages/* must not mention application domains (base list + each app's boundary-words.json)
//  - packages/core, packages/schema and packages/data must not depend on React or Next.js
//  - packages/ui must not depend on Next.js
// Exit code 1 on any violation.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const PACKAGES = join(ROOT, "packages");

// Any top-level `<name>-app` folder is an application; packages must never import one.
const APP_IMPORT = /from\s+["'][^"']*\b[a-z0-9-]+-app\b[^"']*["']/;

// Domain words: a base list plus each app's own `boundary-words.json` (a JSON array of
// lowercase words), so a new app extends the guard without editing this script.
const BASE_WORDS = ["food", "foodsense", "nutrition", "broccoli", "travel", "traveltaste", "destination", "itinerary"];
const appWords = readdirSync(ROOT)
  .filter((name) => name.endsWith("-app") && statSync(join(ROOT, name)).isDirectory())
  .flatMap((app) => {
    const file = join(ROOT, app, "boundary-words.json");
    if (!existsSync(file)) return [];
    const words = JSON.parse(readFileSync(file, "utf8"));
    if (!Array.isArray(words) || !words.every((w) => typeof w === "string" && /^[a-z0-9]+$/.test(w))) {
      console.error(`${relative(ROOT, file)} must be a JSON array of lowercase words`);
      process.exit(1);
    }
    return words;
  });
const DOMAIN_WORDS = new RegExp(`\\b(${[...new Set([...BASE_WORDS, ...appWords])].join("|")})\\b`, "i");
const REACT_IMPORT = /from\s+["'](react(-dom)?|next)(\/[^"']*)?["']/;
const NEXT_IMPORT = /from\s+["']next(\/[^"']*)?["']/;
const REACT_FREE = new Set(["core", "schema", "data"]);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === "dist") return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const violations = [];
for (const pkg of readdirSync(PACKAGES)) {
  const pkgDir = join(PACKAGES, pkg);
  if (!statSync(pkgDir).isDirectory()) continue;
  for (const file of walk(pkgDir).filter((f) => /\.(ts|tsx|js|mjs|json)$/.test(f))) {
    if (file.endsWith("package.json")) continue;
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      const where = `${relative(ROOT, file)}:${i + 1}`;
      if (APP_IMPORT.test(line)) violations.push(`${where} imports an application folder`);
      if (DOMAIN_WORDS.test(line)) violations.push(`${where} mentions an application domain: "${line.trim()}"`);
      if (REACT_FREE.has(pkg) && REACT_IMPORT.test(line)) violations.push(`${where} imports React or Next.js inside @swiperkit/${pkg}`);
      if (pkg === "ui" && NEXT_IMPORT.test(line)) violations.push(`${where} imports Next.js inside @swiperkit/ui (apps own Next.js)`);
    });
  }
}

if (violations.length) {
  console.error(`Boundary check failed (${violations.length}):\n- ${violations.join("\n- ")}`);
  process.exit(1);
}
console.log("Boundary check passed: packages/ are domain-free and app-independent.");
