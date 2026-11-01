#!/usr/bin/env node
// Enforces the SwiperKit architecture boundary:
//  - packages/* must not import application folders
//  - packages/* must not mention application domains
//  - packages/core and packages/schema must not depend on React
// Exit code 1 on any violation.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const PACKAGES = join(ROOT, "packages");

const APP_IMPORT = /from\s+["'][^"']*(foodsense-app|traveltaste-app)[^"']*["']/;
const DOMAIN_WORDS = /\b(food|foodsense|nutrition|broccoli|travel|traveltaste|destination|itinerary)\b/i;
const REACT_IMPORT = /from\s+["']react(-dom)?(\/[^"']*)?["']/;
const REACT_FREE = new Set(["core", "schema"]);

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
      if (REACT_FREE.has(pkg) && REACT_IMPORT.test(line)) violations.push(`${where} imports React inside @swiperkit/${pkg}`);
    });
  }
}

if (violations.length) {
  console.error(`Boundary check failed (${violations.length}):\n- ${violations.join("\n- ")}`);
  process.exit(1);
}
console.log("Boundary check passed: packages/ are domain-free and app-independent.");
