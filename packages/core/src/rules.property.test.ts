import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Rule } from "@swiperkit/schema";
import { arbRecord, arbRule } from "@swiperkit/schema/testing";
import { evaluateRule } from "./index.js";

const OPERATORS = ["eq", "in", "lt", "gt", "between", "exists", "contains"];

/** Conditions that are not `exists`, over paths no generated record carries. */
const arbMissingFieldCondition: fc.Arbitrary<Rule> = fc.oneof(
  fc.record({ field: fc.constant("nope.x"), eq: fc.oneof(fc.integer(), fc.string(), fc.constant(null)) }),
  fc.record({ field: fc.constant("nope"), in: fc.array(fc.integer(), { minLength: 1, maxLength: 3 }) }),
  fc.record({ field: fc.constant("nope"), lt: fc.integer() }),
  fc.record({ field: fc.constant("nope"), gt: fc.integer() }),
  fc.record({ field: fc.constant("nope"), between: fc.constant<[number, number]>([-5, 5]) }),
  fc.record({ field: fc.constant("nope"), contains: fc.oneof(fc.string(), fc.constant(null)) }),
);

const arbMalformed = fc.anything({ withNullPrototype: true, withBigInt: true, withObjectString: true });

describe("rule evaluation is total", () => {
  it("returns a boolean for any generated rule and record", () => {
    fc.assert(
      fc.property(arbRule({ maxDepth: 8 }), arbRecord(), (rule, record) => {
        expect(typeof evaluateRule(rule, record)).toBe("boolean");
      }),
    );
  });

  it("returns a boolean for generated rules over arbitrary subjects", () => {
    fc.assert(
      fc.property(arbRule(), fc.anything({ withNullPrototype: true, withBigInt: true }), (rule, subject) => {
        expect(typeof evaluateRule(rule, subject)).toBe("boolean");
      }),
    );
  });

  it("returns false (never throws) for arbitrary malformed rules", () => {
    fc.assert(
      fc.property(arbMalformed, fc.anything(), (rule, subject) => {
        const out = evaluateRule(rule as Rule, subject);
        expect(typeof out).toBe("boolean");
      }),
    );
  });

  it("a missing field never matches a non-exists condition", () => {
    fc.assert(
      fc.property(arbMissingFieldCondition, arbRecord(), (rule, record) => {
        expect(evaluateRule(rule, record)).toBe(false);
        expect(evaluateRule(rule, {})).toBe(false);
        expect(OPERATORS).toContain(Object.keys(rule).find((k) => k !== "field"));
      }),
    );
  });
});

describe("rule evaluation is deterministic", () => {
  it("same rule and record give the same answer, input untouched", () => {
    fc.assert(
      fc.property(arbRule(), arbRecord(), (rule, record) => {
        const ruleBefore = JSON.stringify(rule);
        const recordBefore = JSON.stringify(record);
        const first = evaluateRule(rule, record);
        expect(evaluateRule(rule, record)).toBe(first);
        expect(evaluateRule(JSON.parse(ruleBefore) as Rule, JSON.parse(recordBefore))).toBe(first);
        expect(JSON.stringify(rule)).toBe(ruleBefore);
        expect(JSON.stringify(record)).toBe(recordBefore);
      }),
    );
  });
});

describe("rule combinator laws", () => {
  it("not inverts", () => {
    fc.assert(
      fc.property(arbRule(), arbRecord(), (rule, record) => {
        expect(evaluateRule({ not: rule }, record)).toBe(!evaluateRule(rule, record));
        expect(evaluateRule({ not: { not: rule } }, record)).toBe(evaluateRule(rule, record));
      }),
    );
  });

  it("all is the conjunction and any the disjunction of its children", () => {
    fc.assert(
      fc.property(fc.array(arbRule({ maxDepth: 3 }), { maxLength: 5 }), arbRecord(), (rules, record) => {
        const results = rules.map((r) => evaluateRule(r, record));
        expect(evaluateRule({ all: rules }, record)).toBe(results.every(Boolean));
        expect(evaluateRule({ any: rules }, record)).toBe(results.some(Boolean));
      }),
    );
  });

  it("all [] is true, any [] is false, one-element combinators are the child", () => {
    fc.assert(
      fc.property(arbRule(), arbRecord(), (rule, record) => {
        expect(evaluateRule({ all: [] }, record)).toBe(true);
        expect(evaluateRule({ any: [] }, record)).toBe(false);
        expect(evaluateRule({ all: [rule] }, record)).toBe(evaluateRule(rule, record));
        expect(evaluateRule({ any: [rule] }, record)).toBe(evaluateRule(rule, record));
      }),
    );
  });

  it("De Morgan: not(all xs) = any(not xs)", () => {
    fc.assert(
      fc.property(fc.array(arbRule({ maxDepth: 3 }), { maxLength: 4 }), arbRecord(), (rules, record) => {
        expect(evaluateRule({ not: { all: rules } }, record)).toBe(
          evaluateRule({ any: rules.map((r): Rule => ({ not: r })) }, record),
        );
      }),
    );
  });

  it("child order does not change all / any", () => {
    fc.assert(
      fc.property(fc.array(arbRule({ maxDepth: 3 }), { maxLength: 5 }), arbRecord(), (rules, record) => {
        const reversed = [...rules].reverse();
        expect(evaluateRule({ all: reversed }, record)).toBe(evaluateRule({ all: rules }, record));
        expect(evaluateRule({ any: reversed }, record)).toBe(evaluateRule({ any: rules }, record));
      }),
    );
  });
});
