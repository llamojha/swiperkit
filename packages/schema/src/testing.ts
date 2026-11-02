// fast-check arbitraries for schema-valid values. Dev only: exported as `@swiperkit/schema/testing`
// and never re-exported from the package index.
import fc from "fast-check";
import type { Condition, Rule } from "./rule.js";
import { MAX_RULE_DEPTH } from "./rule.js";
import type { JsonPrimitive } from "./primitives.js";

/** Field paths shared by `arbRule` and `arbRecord`, so generated rules often hit generated records. */
export const FIELD_POOL = ["a", "b", "c", "d", "meta.x", "meta.y", "deep.n.z", "list.0"] as const;

const SMALL_STRINGS = ["x", "y", "z", "", "alpha", "beta"] as const;

const arbSmallString = fc.constantFrom(...SMALL_STRINGS);
const arbSmallNumber = fc.integer({ min: -5, max: 5 });

const arbPrimitive: fc.Arbitrary<JsonPrimitive> = fc.oneof(
  arbSmallString,
  arbSmallNumber,
  fc.boolean(),
  fc.constant(null),
);

const arbField = fc.constantFrom(...FIELD_POOL);

const arbCondition: fc.Arbitrary<Condition> = fc.oneof(
  fc.record({ field: arbField, eq: arbPrimitive }),
  fc.record({ field: arbField, in: fc.array(arbPrimitive, { minLength: 1, maxLength: 4 }) }),
  fc.record({ field: arbField, lt: arbSmallNumber }),
  fc.record({ field: arbField, gt: arbSmallNumber }),
  fc
    .record({ field: arbField, a: arbSmallNumber, b: arbSmallNumber })
    .map(({ field, a, b }) => ({ field, between: [Math.min(a, b), Math.max(a, b)] as [number, number] })),
  fc.record({ field: arbField, exists: fc.boolean() }),
  fc.record({ field: arbField, contains: arbPrimitive }),
);

/**
 * A schema-valid rule. `maxDepth` counts the condition as depth 1 and is clamped to
 * `[1, MAX_RULE_DEPTH]`; the default is 4.
 */
export function arbRule(options: { maxDepth?: number } = {}): fc.Arbitrary<Rule> {
  const maxDepth = Math.min(Math.max(Math.trunc(options.maxDepth ?? 4), 1), MAX_RULE_DEPTH);
  const build = (depth: number): fc.Arbitrary<Rule> => {
    if (depth >= maxDepth) return arbCondition;
    const child = build(depth + 1);
    return fc.oneof(
      { weight: 3, arbitrary: arbCondition },
      { weight: 1, arbitrary: fc.array(child, { maxLength: 4 }).map((all): Rule => ({ all })) },
      { weight: 1, arbitrary: fc.array(child, { maxLength: 4 }).map((any): Rule => ({ any })) },
      { weight: 1, arbitrary: child.map((not): Rule => ({ not })) },
    );
  };
  return build(1);
}

type RecordValue = JsonPrimitive | string[];
const arbRecordValue: fc.Arbitrary<RecordValue> = fc.oneof(
  arbPrimitive,
  fc.array(arbSmallString, { maxLength: 3 }),
);

/** A plain JSON object whose optional keys line up with `FIELD_POOL`. */
export function arbRecord(): fc.Arbitrary<Record<string, unknown>> {
  const opt = <T>(arb: fc.Arbitrary<T>) => fc.option(arb, { nil: undefined });
  return fc
    .record({
      a: opt(arbRecordValue),
      b: opt(arbRecordValue),
      c: opt(arbRecordValue),
      d: opt(arbRecordValue),
      meta: opt(fc.record({ x: opt(arbRecordValue), y: opt(arbRecordValue) })),
      deep: opt(fc.record({ n: opt(fc.record({ z: opt(arbRecordValue) })) })),
      list: opt(fc.array(arbRecordValue, { maxLength: 3 })),
    })
    .map((r) => JSON.parse(JSON.stringify(r)) as Record<string, unknown>); // drop undefined keys
}
