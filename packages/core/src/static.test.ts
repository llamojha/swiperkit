import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));
const FORBIDDEN: [string, RegExp][] = [
  ["eval(", /\beval\s*\(/],
  ["new Function", /\bnew\s+Function\b/],
  ["Function(", /\bFunction\s*\(/],
  ["Math.random", /\bMath\s*\.\s*random\b/],
  ["Date", /\bDate\b/],
  ["crypto", /\bcrypto\b/],
  ["setTimeout", /\bsetTimeout\b/],
];

/** Strips comments so prose may mention a forbidden name. */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("core source is deterministic and free of dynamic code (Req 16.3, N2)", () => {
  const files = readdirSync(SRC).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));

  it("scans at least the group 1 modules", () => {
    expect(files).toEqual(expect.arrayContaining(["random.ts", "result.ts", "rules.ts", "index.ts"]));
  });

  it.each(FORBIDDEN)("no %s in packages/core/src", (_name, pattern) => {
    for (const file of files) {
      expect(pattern.test(code(readFileSync(SRC + file, "utf8"))), `${file} matches ${pattern}`).toBe(false);
    }
  });
});
