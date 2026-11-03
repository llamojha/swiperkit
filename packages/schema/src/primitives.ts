import { z } from "zod";

/** Adds a custom issue that carries a stable machine-readable `code` (read by `toIssues`). */
export function addCustomIssue(
  ctx: z.RefinementCtx,
  code: string,
  message: string,
  path: (string | number)[] = [],
): void {
  ctx.addIssue({ code: "custom", message, path, params: { code } });
}

export const JsonPrimitiveSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
// z.number() already rejects NaN and +-Infinity in Zod 4, so every number here is finite.

export type JsonPrimitive = z.output<typeof JsonPrimitiveSchema>;
// Recursive: Zod cannot infer a self-referencing union, so this type is written by hand
// (allowed by Requirement 14.1); `JsonValueSchema` is checked against it by annotation.
export type JsonValue = JsonPrimitive | JsonValue[] | { [k: string]: JsonValue };

export const MAX_JSON_DEPTH = 32;

function isPlainObject(v: object): v is Record<string, unknown> {
  const proto: unknown = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function checkJson(
  value: unknown,
  depth: number,
  path: (string | number)[],
  ctx: z.RefinementCtx,
): void {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      addCustomIssue(ctx, "invalid-value", "Numbers must be finite.", path);
    }
    return;
  }
  if (typeof value !== "object") {
    addCustomIssue(ctx, "invalid-type", `Expected a JSON value, got ${typeof value}.`, path);
    return;
  }
  if (depth > MAX_JSON_DEPTH) {
    addCustomIssue(ctx, "too-big", `JSON nests deeper than ${MAX_JSON_DEPTH} levels.`, path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => checkJson(item, depth + 1, [...path, i], ctx));
    return;
  }
  if (!isPlainObject(value)) {
    addCustomIssue(ctx, "invalid-type", "Expected a plain JSON object.", path);
    return;
  }
  for (const key of Object.keys(value)) checkJson(value[key], depth + 1, [...path, key], ctx);
}

/** Any JSON value: finite numbers, plain objects, nesting up to `MAX_JSON_DEPTH`. */
export const JsonValueSchema: z.ZodType<JsonValue> = z
  .unknown()
  .superRefine((value, ctx) => checkJson(value, 1, [], ctx)) as unknown as z.ZodType<JsonValue>;

const RESERVED_SEGMENTS = new Set(["__proto__", "prototype", "constructor"]);

export const FieldPathSchema = z
  .string()
  .regex(/^[A-Za-z_$][A-Za-z0-9_$-]*(\.[A-Za-z0-9_$-]+)*$/)
  .refine((p) => !p.split(".").some((s) => RESERVED_SEGMENTS.has(s)), {
    message: "Field paths must not contain __proto__, prototype or constructor segments.",
  });

export const IdSchema = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/); // app, deck, theme ids
export const ActionIdSchema = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
export const TraitIdSchema = ActionIdSchema;
export const CardIdSchema = z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
export const FunctionNameSchema = z.string().regex(/^[a-z][a-zA-Z0-9-]{0,47}$/);

export type FieldPath = z.output<typeof FieldPathSchema>;
export type ActionId = z.output<typeof ActionIdSchema>;
export type TraitId = z.output<typeof TraitIdSchema>;
export type CardId = z.output<typeof CardIdSchema>;
