import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../src", import.meta.url));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** Strips comments so prose may mention a forbidden name. */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

const files = walk(SRC).filter((f) => f.endsWith(".ts"));
const sources = files.map((file) => ({ name: relative(SRC, file), text: code(readFileSync(file, "utf8")) }));

const FORBIDDEN: [string, RegExp][] = [
  ["eval(", /\beval\s*\(/],
  ["new Function", /\bnew\s+Function\b/],
  ["Function(", /\bFunction\s*\(/],
  ["Math.random", /\bMath\s*\.\s*random\b/],
  ["Date", /\bDate\b/],
  ["setTimeout", /\bsetTimeout\b/],
  ["setInterval", /\bsetInterval\b/],
  ["fetch(", /\bfetch\s*\(/],
  ["node:http", /["']node:(https?|net|dgram|dns|tls)["']/],
  ["React or Next import", /from\s+["'](react(-dom)?|next)(\/[^"']*)?["']/],
  ["app folder import", /from\s+["'][^"']*\b[a-z0-9-]+-app\b[^"']*["']/],
  ["deep @swiperkit import", /from\s+["']@swiperkit\/[a-z]+\/(?!testing["'])[^"']*["']/],
];

describe("data source is deterministic, offline and contract-bound (Req 1.2, 1.4, N3)", () => {
  it("scans the group 1 modules", () => {
    const names = sources.map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(["errors.ts", "index.ts", "io/read.ts", "io/read-csv.ts"]));
  });

  it.each(FORBIDDEN)("no %s in packages/data/src", (_name, pattern) => {
    for (const { name, text } of sources) {
      expect(pattern.test(text), `${name} matches ${pattern}`).toBe(false);
    }
  });

  it("imports only @swiperkit/schema and @swiperkit/core packages by their entry", () => {
    for (const { name, text } of sources) {
      for (const match of text.matchAll(/from\s+["'](@swiperkit\/[a-z]+)["']/g)) {
        expect(["@swiperkit/schema", "@swiperkit/core"], `${name} imports ${match[1]}`).toContain(match[1]);
      }
    }
  });

  it("serialises only through stringifyCanonical / stringifyDeck: no JSON.stringify( in src/pipeline (Req 1.3, 13.2, 17.1)", () => {
    for (const { name, text } of sources.filter((s) => s.name.startsWith("pipeline/"))) {
      expect(/\bJSON\s*\.\s*stringify\s*\(/.test(text), `${name} calls JSON.stringify(`).toBe(false);
    }
  });

  it("scans the group 3 modules", () => {
    const names = sources.map((s) => s.name);
    expect(names).toEqual(
      expect.arrayContaining(["pipeline/select.ts", "pipeline/build.ts", "pipeline/report.ts"]),
    );
  });

  it("keeps src/pipeline free of node: imports", () => {
    for (const { name, text } of sources.filter((s) => s.name.startsWith("pipeline/"))) {
      expect(/["']node:/.test(text), `${name} imports a node: module`).toBe(false);
    }
  });

  it("has exactly one dynamic import(), the config load in cli.ts (Req 1.4, 18.3)", () => {
    const found = sources.flatMap(({ name, text }) =>
      [...text.matchAll(/(?<![.\w])import\s*\(/g)].map(() => name),
    );
    expect(found).toEqual(["cli.ts"]);
  });
});
