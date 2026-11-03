import { z } from "zod";
import { FieldPathSchema, JsonPrimitiveSchema, addCustomIssue } from "./primitives.js";

export const MAX_RULE_DEPTH = 8;
export const MAX_RULE_CHILDREN = 32;
export const RULE_OPERATORS = ["eq", "in", "lt", "gt", "between", "exists", "contains"] as const;

const Num = z.number();

export const ConditionSchema = z.union([
  z.strictObject({ field: FieldPathSchema, eq: JsonPrimitiveSchema }),
  z.strictObject({ field: FieldPathSchema, in: z.array(JsonPrimitiveSchema).min(1).max(256) }),
  z.strictObject({ field: FieldPathSchema, lt: Num }),
  z.strictObject({ field: FieldPathSchema, gt: Num }),
  z.strictObject({
    field: FieldPathSchema,
    between: z.tuple([Num, Num]).refine(([a, b]) => a <= b, {
      message: "between needs min <= max.",
    }),
  }),
  z.strictObject({ field: FieldPathSchema, exists: z.boolean() }),
  z.strictObject({ field: FieldPathSchema, contains: JsonPrimitiveSchema }),
]);

export type Condition = z.output<typeof ConditionSchema>;
// Recursive: written by hand, proven equal to the schema's inferred type in test/rule.types.test.ts.
export type Rule = Condition | { all: Rule[] } | { any: Rule[] } | { not: Rule };

const RuleShape: z.ZodType<Rule> = z.lazy(() =>
  z.union([
    ConditionSchema,
    z.strictObject({ all: z.array(RuleShape) }),
    z.strictObject({ any: z.array(RuleShape) }),
    z.strictObject({ not: RuleShape }),
  ]),
);

type Path = (string | number)[];

function checkComplexity(rule: Rule, depth: number, path: Path, ctx: z.RefinementCtx): void {
  if (depth > MAX_RULE_DEPTH) {
    addCustomIssue(ctx, "rule-too-complex", `Rules may nest at most ${MAX_RULE_DEPTH} levels.`, path);
    return;
  }
  if ("field" in rule) return;
  if ("not" in rule) {
    checkComplexity(rule.not, depth + 1, [...path, "not"], ctx);
    return;
  }
  const key = "all" in rule ? "all" : "any";
  const children = "all" in rule ? rule.all : rule.any;
  if (children.length > MAX_RULE_CHILDREN) {
    addCustomIssue(
      ctx,
      "rule-too-complex",
      `A combinator may hold at most ${MAX_RULE_CHILDREN} rules.`,
      [...path, key],
    );
    return;
  }
  children.forEach((child, i) => checkComplexity(child, depth + 1, [...path, key, i], ctx));
}

/** A rule: one condition or an `all` / `any` / `not` combinator, up to `MAX_RULE_DEPTH` deep. */
export const RuleSchema: z.ZodType<Rule> = RuleShape.superRefine((rule, ctx) =>
  checkComplexity(rule, 1, [], ctx),
);
