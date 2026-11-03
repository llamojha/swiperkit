import fc from "fast-check";
import { describe, expect, expectTypeOf, it } from "vitest";
import type { z } from "zod";
import { runParse } from "../src/api.js";
import type { Action } from "../src/action.js";
import { ActionSchema, RESERVED_KEYS } from "../src/action.js";
import { EFFECT_PRIMITIVES, EffectSchema } from "../src/effect.js";
import type { Condition, Rule } from "../src/rule.js";
import { MAX_RULE_DEPTH, RuleSchema } from "../src/rule.js";
import { FIELD_POOL, arbRecord, arbRule } from "../src/testing.js";

type Path = (string | number)[];

function failure(schema: z.ZodType, input: unknown) {
  const result = runParse(schema, input);
  if (result.ok) throw new Error(`expected failure for ${JSON.stringify(input)}`);
  return result.issues;
}

function nest(depth: number): Rule {
  let rule: Rule = { field: "a", exists: true };
  for (let i = 1; i < depth; i++) rule = { not: rule };
  return rule;
}

describe("RuleSchema: one valid and one invalid case per operator", () => {
  const cases: { op: string; valid: unknown; invalid: unknown; path: Path }[] = [
    { op: "eq", valid: { field: "a", eq: "x" }, invalid: { field: "a", eq: [1] }, path: [] },
    { op: "in", valid: { field: "a", in: [1, "x", null] }, invalid: { field: "a", in: [] }, path: ["in"] },
    { op: "lt", valid: { field: "a", lt: 3 }, invalid: { field: "a", lt: "3" }, path: ["lt"] },
    { op: "gt", valid: { field: "a", gt: -3.5 }, invalid: { field: "a", gt: Number.NaN }, path: ["gt"] },
    {
      op: "between",
      valid: { field: "a", between: [1, 1] },
      invalid: { field: "a", between: [2, 1] },
      path: ["between"],
    },
    { op: "exists", valid: { field: "a", exists: false }, invalid: { field: "a", exists: "yes" }, path: ["exists"] },
    {
      op: "contains",
      valid: { field: "a.b", contains: "x" },
      invalid: { field: "a", contains: { k: 1 } },
      path: [],
    },
  ];

  it.each(cases)("$op accepts a valid condition", ({ valid }) => {
    expect(runParse(RuleSchema, valid).ok).toBe(true);
  });

  it.each(cases)("$op reports an invalid condition under its operand", ({ invalid, path }) => {
    const issues = failure(RuleSchema, invalid);
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues) expect(issue.path.slice(0, path.length)).toEqual(path);
    // The issue never points at the whole rule when the operand is the problem.
    if (path.length > 0) expect(issues.map((i) => i.path)).toContainEqual(path);
  });

  it("rejects two operators, no operator, unknown keys and unsafe fields", () => {
    for (const bad of [
      { field: "a", eq: 1, lt: 2 },
      { field: "a" },
      { field: "a", eq: 1, extra: true },
      { field: "__proto__", eq: 1 },
      { eq: 1 },
    ]) {
      expect(runParse(RuleSchema, bad).ok).toBe(false);
    }
  });

  it("reports a bad field path at the field", () => {
    const issues = failure(RuleSchema, { field: "a.constructor", eq: 1 });
    expect(issues[0]).toMatchObject({ path: ["field"] });
  });
});

describe("RuleSchema: combinators and limits", () => {
  it("accepts all, any, not, including empty lists", () => {
    for (const rule of [
      { all: [] },
      { any: [] },
      { not: { field: "a", exists: false } },
      { all: [{ field: "a", eq: 1 }, { any: [{ field: "b", lt: 2 }] }] },
    ]) {
      expect(runParse(RuleSchema, rule).ok).toBe(true);
    }
  });

  it("reports an invalid nested condition at its own path", () => {
    const issues = failure(RuleSchema, { all: [{ field: "a", eq: 1 }, { not: { field: "b", lt: "x" } }] });
    expect(issues.map((i) => i.path)).toContainEqual(["all", 1, "not", "lt"]);
  });

  it("accepts depth 8 and rejects depth 9 with rule-too-complex at the offending node", () => {
    expect(runParse(RuleSchema, nest(MAX_RULE_DEPTH)).ok).toBe(true);
    const issues = failure(RuleSchema, nest(MAX_RULE_DEPTH + 1));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.code).toBe("rule-too-complex");
    expect(issues[0]?.path).toEqual(Array<string>(MAX_RULE_DEPTH).fill("not"));
  });

  it("accepts 32 children and rejects 33 with rule-too-complex at the combinator", () => {
    const child = { field: "a", exists: true };
    expect(runParse(RuleSchema, { any: Array(32).fill(child) }).ok).toBe(true);
    const issues = failure(RuleSchema, { all: [{ any: Array(33).fill(child) }] });
    expect(issues).toEqual([expect.objectContaining({ code: "rule-too-complex", path: ["all", 0, "any"] })]);
  });

  it("rejects functions and code strings as rules", () => {
    expect(runParse(RuleSchema, () => true).ok).toBe(false);
    expect(runParse(RuleSchema, "a === 1").ok).toBe(false);
  });
});

describe("Rule type", () => {
  it("equals the schema's inferred output", () => {
    expectTypeOf<z.output<typeof RuleSchema>>().toEqualTypeOf<Rule>();
    expectTypeOf<Condition>().toExtend<Rule>();
    expectTypeOf<{ all: Rule[] }>().toExtend<Rule>();
    expectTypeOf<{ not: { any: Rule[] } }>().toExtend<Rule>();
  });
});

const validAction = { id: "keep", label: "Keep", direction: "right", key: "ArrowRight" };

describe("ActionSchema", () => {
  it("accepts a minimal and a full action", () => {
    expect(runParse(ActionSchema, validAction).ok).toBe(true);
    expect(runParse(ActionSchema, { ...validAction, hint: "Moves it to the keep pile" }).ok).toBe(true);
  });

  it("types the output", () => {
    expectTypeOf<Action["direction"]>().toEqualTypeOf<"left" | "right" | "up" | "down">();
  });

  it.each([
    ["id", { ...validAction, id: "Keep" }, ["id"]],
    ["label", { ...validAction, label: "" }, ["label"]],
    ["direction", { ...validAction, direction: "diagonal" }, ["direction"]],
    ["key", { ...validAction, key: "" }, ["key"]],
    ["hint", { ...validAction, hint: "x".repeat(81) }, ["hint"]],
    ["unknown key", { ...validAction, meaning: "yes" }, ["meaning"]],
  ] as [string, unknown, Path][])("rejects a bad %s at its path", (_name, input, path) => {
    expect(failure(ActionSchema, input)[0]?.path).toEqual(path);
  });

  it("lists the reserved keys", () => {
    expect(RESERVED_KEYS).toEqual(["Enter", " ", "Tab", "Escape"]);
  });
});

describe("EffectSchema: one valid and one invalid case per primitive", () => {
  const cases: { op: (typeof EFFECT_PRIMITIVES)[number]; valid: unknown; invalid: unknown; path: Path }[] = [
    { op: "score", valid: { score: -2.5 }, invalid: { score: "1" }, path: ["score"] },
    { op: "streak", valid: { streak: "reset" }, invalid: { streak: "stop" }, path: ["streak"] },
    { op: "tally", valid: { tally: "meta.k" }, invalid: { tally: "meta.__proto__" }, path: ["tally"] },
    { op: "review", valid: { review: true }, invalid: { review: false }, path: ["review"] },
    { op: "traits", valid: { traits: -0.5 }, invalid: { traits: 1.01 }, path: ["traits"] },
    { op: "flag", valid: { flag: "seen" }, invalid: { flag: "Seen" }, path: ["flag"] },
    {
      op: "custom",
      valid: { custom: "myEffect", args: { k: [1, "a", null] } },
      invalid: { custom: "myEffect", args: { k: Number.POSITIVE_INFINITY } },
      path: ["args", "k"],
    },
  ];

  it("covers every primitive", () => {
    expect(cases.map((c) => c.op)).toEqual([...EFFECT_PRIMITIVES]);
  });

  it.each(cases)("$op accepts a valid effect", ({ valid }) => {
    expect(runParse(EffectSchema, valid).ok).toBe(true);
  });

  it.each(cases)("$op reports an invalid effect at $path", ({ invalid, path }) => {
    expect(failure(EffectSchema, invalid).map((i) => i.path)).toContainEqual(path);
  });

  it("accepts custom without args and the traits bounds", () => {
    expect(runParse(EffectSchema, { custom: "fn" }).ok).toBe(true);
    expect(runParse(EffectSchema, { traits: 1 }).ok).toBe(true);
    expect(runParse(EffectSchema, { traits: -1 }).ok).toBe(true);
    expect(failure(EffectSchema, { traits: -1.01 })[0]?.code).toBe("too-small");
    expect(failure(EffectSchema, { traits: 1.01 })[0]?.code).toBe("too-big");
  });

  it("rejects zero keys, two primitives and unknown keys at the effect itself", () => {
    for (const bad of [{}, { score: 1, review: true }, { score: 1, extra: 2 }, { sc0re: 1 }]) {
      const issues = failure(EffectSchema, bad);
      expect(issues.length).toBeGreaterThan(0);
    }
    expect(failure(EffectSchema, {})[0]?.path).toEqual([]);
    expect(failure(EffectSchema, { score: 1, review: true })[0]?.path).toEqual([]);
    expect(failure(EffectSchema, { score: 1, extra: 2 })[0]).toMatchObject({
      code: "unrecognized-key",
      path: ["extra"],
    });
  });

  it("rejects functions", () => {
    expect(runParse(EffectSchema, { custom: () => 1 }).ok).toBe(false);
  });
});

describe("arbRule and arbRecord (testing subpath)", () => {
  it("arbRule generates only valid rules, at the requested depth", () => {
    fc.assert(
      fc.property(arbRule({ maxDepth: 5 }), (rule) => runParse(RuleSchema, rule).ok),
      { seed: 1, numRuns: 300 },
    );
  });

  it("arbRule({ maxDepth: 1 }) yields conditions only; large maxDepth is clamped to the limit", () => {
    fc.assert(
      fc.property(arbRule({ maxDepth: 1 }), (rule) => "field" in rule),
      { seed: 2, numRuns: 100 },
    );
    fc.assert(
      fc.property(arbRule({ maxDepth: 50 }), (rule) => runParse(RuleSchema, rule).ok),
      { seed: 3, numRuns: 200 },
    );
  });

  it("arbRecord generates plain JSON objects whose fields come from the pool", () => {
    fc.assert(
      fc.property(arbRecord(), (record) => {
        const roundTrip: unknown = JSON.parse(JSON.stringify(record));
        expect(roundTrip).toEqual(record);
        expect(Object.getPrototypeOf(record)).toBe(Object.prototype);
        expect(Object.keys(record).every((k) => FIELD_POOL.some((p) => p.split(".")[0] === k))).toBe(true);
      }),
      { seed: 4, numRuns: 200 },
    );
  });

  it("generated rules sometimes match generated records' fields", () => {
    const samples = fc.sample(fc.tuple(arbRule({ maxDepth: 1 }), arbRecord()), { seed: 5, numRuns: 300 });
    const hits = samples.filter(([rule, record]) => {
      if (!("field" in rule)) return false;
      let v: unknown = record;
      for (const seg of rule.field.split(".")) {
        v = typeof v === "object" && v !== null ? (v as Record<string, unknown>)[seg] : undefined;
      }
      return v !== undefined;
    });
    expect(hits.length).toBeGreaterThan(20);
  });
});
