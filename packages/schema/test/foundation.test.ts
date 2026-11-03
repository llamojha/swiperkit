import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formatPath, runParse, toIssues } from "../src/api.js";
import {
  FieldPathSchema,
  JsonValueSchema,
  MAX_JSON_DEPTH,
} from "../src/primitives.js";
import { SCHEMA_VERSION, SchemaVersionSchema, isCompatibleVersion } from "../src/version.js";

describe("isCompatibleVersion", () => {
  const table: [string, string, boolean][] = [
    ["0.1.0", "0.1.0", true],
    ["0.1.7", "0.1.0", true],
    ["0.2.0", "0.1.0", false],
    ["0.0.9", "0.1.0", false],
    ["1.0.0", "0.1.0", false],
    ["1.0.0", "1.2.0", true],
    ["1.2.5", "1.2.0", true],
    ["1.3.0", "1.2.0", false],
    ["2.0.0", "1.2.0", false],
    ["0.9.0", "1.2.0", false],
    ["1.2", "1.2.0", false],
    ["v1.2.0", "1.2.0", false],
    ["", "1.2.0", false],
    ["01.2.0", "1.2.0", false],
  ];
  it.each(table)("%s against %s is %s", (v, current, expected) => {
    expect(isCompatibleVersion(v, current)).toBe(expected);
  });

  it("defaults to SCHEMA_VERSION", () => {
    expect(isCompatibleVersion(SCHEMA_VERSION)).toBe(true);
  });
});

describe("SchemaVersionSchema", () => {
  it("accepts a compatible version", () => {
    expect(runParse(SchemaVersionSchema, "0.1.3")).toEqual({ ok: true, value: "0.1.3" });
  });

  it("rejects others with unsupported-schema-version inside an object at schemaVersion", () => {
    const result = runParse(z.object({ schemaVersion: SchemaVersionSchema }), {
      schemaVersion: "9.0.0",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]).toMatchObject({
        code: "unsupported-schema-version",
        path: ["schemaVersion"],
      });
    }
  });

  it("rejects a non-semver string with the same code", () => {
    const result = runParse(SchemaVersionSchema, "latest");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0]?.code).toBe("unsupported-schema-version");
  });
});

describe("FieldPathSchema", () => {
  const accepted = ["a", "a.b", "a.b.0.c", "meta.x-y", "_a", "$a", "a.0", "A_1.b-2"];
  const rejected = [
    "",
    "1a",
    "a.",
    ".a",
    "a..b",
    "a b",
    "a[0]",
    "__proto__",
    "a.__proto__",
    "prototype",
    "a.prototype.b",
    "constructor",
    "x.constructor",
    "-a",
  ];
  it.each(accepted)("accepts %j", (p) => {
    expect(FieldPathSchema.safeParse(p).success).toBe(true);
  });
  it.each(rejected)("rejects %j", (p) => {
    expect(FieldPathSchema.safeParse(p).success).toBe(false);
  });
  it("allows segments that merely contain a reserved word", () => {
    expect(FieldPathSchema.safeParse("constructors.prototypes").success).toBe(true);
  });
});

describe("JsonValueSchema", () => {
  it("accepts nested JSON", () => {
    expect(JsonValueSchema.safeParse({ a: [1, "x", null, { b: true }] }).success).toBe(true);
  });
  it("rejects non-finite numbers, undefined, functions and class instances with a path", () => {
    for (const bad of [Number.NaN, Infinity, undefined, () => 1, new Date()]) {
      const result = runParse(JsonValueSchema, { k: [bad] });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.issues[0]?.path).toEqual(["k", 0]);
    }
  });
  it("rejects nesting deeper than the limit and cyclic values without throwing", () => {
    let deep: unknown = 1;
    for (let i = 0; i < MAX_JSON_DEPTH + 2; i++) deep = [deep];
    expect(runParse(JsonValueSchema, deep).ok).toBe(false);
    const cyclic: Record<string, unknown> = {};
    cyclic["self"] = cyclic;
    expect(runParse(JsonValueSchema, cyclic).ok).toBe(false);
  });
});

describe("formatPath", () => {
  it.each([
    [["cards", 2, "id"], "cards[2].id"],
    [["a", "b", "c"], "a.b.c"],
    [[0, "a"], "[0].a"],
    [["meta", "nutri-score"], 'meta["nutri-score"]'],
    [[], ""],
  ] as [(string | number)[], string][])("%j -> %s", (path, expected) => {
    expect(formatPath(path)).toBe(expected);
  });
});

describe("runParse and toIssues", () => {
  it("returns a result, never throws, on a throwing getter", () => {
    const hostile = {
      get a(): never {
        throw new Error("boom");
      },
    };
    const result = runParse(z.object({ a: z.string() }), hostile);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0]).toMatchObject({ code: "unparseable", path: [] });
  });

  it("maps built-in Zod codes and reports one issue per unrecognized key", () => {
    const schema = z.strictObject({ s: z.string().min(2), n: z.number().max(1) });
    const result = runParse(schema, { s: "a", n: 5, extra: 1, other: 2 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const byPath = Object.fromEntries(result.issues.map((i) => [formatPath(i.path), i.code]));
      expect(byPath).toEqual({
        s: "too-small",
        n: "too-big",
        extra: "unrecognized-key",
        other: "unrecognized-key",
      });
    }
  });

  it("always yields at least one issue", () => {
    expect(toIssues([])).toHaveLength(1);
  });
});

describe("static scan (N2)", () => {
  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  }
  const src = new URL("../src", import.meta.url).pathname;
  const files = walk(src).filter((f) => f.endsWith(".ts"));

  it("finds source files", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it("contains no eval, new Function, Function() or computed import()", () => {
    const forbidden = /\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(|\bimport\s*\(/;
    const hits = files.filter((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .some((line) => forbidden.test(line)),
    );
    expect(hits).toEqual([]);
  });
});
