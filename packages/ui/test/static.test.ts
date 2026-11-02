// @vitest-environment node
// Static guards for the package (Req 1.1-1.3, 1.5, 1.6, N4; 20.1, 20.2 are in tokens-static.test.ts).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

export const PKG = fileURLToPath(new URL("..", import.meta.url));
const REPO = join(PKG, "..", "..");

export function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === "dist") return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const srcFiles = walk(join(PKG, "src")).filter((f) => /\.(ts|tsx)$/.test(f));
const testFiles = walk(join(PKG, "test")).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith("static.test.ts"));
const sourceAndTests = [...srcFiles, ...testFiles];
const at = (file: string): string => relative(PKG, file);

/** Directive position: the first statement, after comments and blank lines. */
function firstStatement(source: string): string {
  const withoutBlockComments = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const line = withoutBlockComments.split("\n").find((l) => l.trim() !== "" && !l.trim().startsWith("//"));
  return (line ?? "").trim();
}

describe("package boundaries", () => {
  it("has source files to check", () => {
    expect(srcFiles.length).toBeGreaterThan(5);
  });

  it("imports nothing from next (Req 1.2)", () => {
    const bad = sourceAndTests.filter((f) => /from\s+["']next(\/[^"']*)?["']|require\(["']next/.test(readFileSync(f, "utf8")));
    expect(bad.map(at)).toEqual([]);
  });

  it("has no deep @swiperkit/*/src import and no app folder import (Req 1.2)", () => {
    const bad = sourceAndTests.filter((f) => /@swiperkit\/[a-z]+\/src|from\s+["'][^"']*[a-z0-9-]+-app\b/.test(readFileSync(f, "utf8")));
    expect(bad.map(at)).toEqual([]);
  });

  it("routes every contract type through contract-stub (group 4 swaps one file)", () => {
    const bad = srcFiles.filter((f) => !f.endsWith("contract-stub.ts") && /from\s+["']@swiperkit\//.test(readFileSync(f, "utf8")));
    expect(bad.map(at)).toEqual([]);
  });

  it('has "use client" as the first statement of every .tsx, index.ts and React hook module (Req 1.3)', () => {
    const needs = srcFiles.filter((f) => {
      const text = readFileSync(f, "utf8");
      return f.endsWith(".tsx") || f.endsWith("/src/index.ts") || /from\s+["']react(-dom)?["']/.test(text);
    });
    expect(needs.length).toBeGreaterThan(0);
    const bad = needs.filter((f) => !/^["']use client["'];?$/.test(firstStatement(readFileSync(f, "utf8"))));
    expect(bad.map(at)).toEqual([]);
  });

  it("does not read browser globals while rendering (Req 1.4): no module-level window/document/localStorage", () => {
    const bad = srcFiles.filter((f) => /^(const|let|var|export const)\s.*=\s*(window|document|localStorage|navigator)\b/m.test(readFileSync(f, "utf8")));
    expect(bad.map(at)).toEqual([]);
  });

  it("contains no emoji code points (N4)", () => {
    const bad = sourceAndTests.filter((f) => /\p{Extended_Pictographic}/u.test(readFileSync(f, "utf8")));
    expect(bad.map(at)).toEqual([]);
  });

  it("contains no application-domain words (Req 1.5)", () => {
    // The base list lives in the boundary script (and cannot be repeated inside packages/).
    const script = readFileSync(join(REPO, "scripts", "check-boundaries.mjs"), "utf8");
    const base = /BASE_WORDS\s*=\s*\[([^\]]*)\]/.exec(script)?.[1] ?? "";
    const words = new Set([...base.matchAll(/"([a-z0-9]+)"/g)].map((m) => m[1] ?? ""));
    expect(words.size).toBeGreaterThan(3);
    for (const name of readdirSync(REPO).filter((n) => n.endsWith("-app"))) {
      const file = join(REPO, name, "boundary-words.json");
      if (existsSync(file)) for (const w of JSON.parse(readFileSync(file, "utf8")) as string[]) words.add(w);
    }
    const pattern = new RegExp(`\\b(${[...words].join("|")})\\b`, "i");
    const bad = [...sourceAndTests, ...walk(join(PKG, "src")).filter((f) => f.endsWith(".css") && !f.includes("/tokens/"))]
      .filter((f) => pattern.test(readFileSync(f, "utf8")));
    expect(bad.map(at)).toEqual([]);
  });

  it("lists only the allowed dependencies and peers (Req 1.1, 1.6)", () => {
    const pkg = JSON.parse(readFileSync(join(PKG, "package.json"), "utf8")) as Record<string, Record<string, string> | string>;
    expect(Object.keys((pkg["dependencies"] as Record<string, string>) ?? {}).sort()).toEqual(["@swiperkit/core", "@swiperkit/schema"]);
    expect(Object.keys((pkg["peerDependencies"] as Record<string, string>) ?? {}).sort()).toEqual(["react", "react-dom"]);
    expect(pkg["devDependencies"]).toBeUndefined();
    expect((pkg["peerDependencies"] as Record<string, string>)["react"]).toMatch(/\^19/);
  });

  it("exports the stylesheet and the tokens (Req 20.3)", () => {
    const pkg = JSON.parse(readFileSync(join(PKG, "package.json"), "utf8")) as { exports: Record<string, string> };
    expect(Object.keys(pkg.exports)).toEqual(expect.arrayContaining([".", "./styles.css", "./tokens.css"]));
  });
});
