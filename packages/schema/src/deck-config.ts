import { z } from "zod";
import { MeterAmountSchema, MeterIdSchema } from "./meters.js";
import {
  ActionIdSchema,
  FieldPathSchema,
  IdSchema,
  JsonPrimitiveSchema,
  TraitIdSchema,
  addCustomIssue,
} from "./primitives.js";
import { RuleSchema } from "./rule.js";

/** Where a value comes from: a field path, a `{path}` template, or a constant. */
export const ValueSourceSchema = z.union([
  FieldPathSchema,
  z.strictObject({ template: z.string().min(1).max(500) }),
  z.strictObject({ const: JsonPrimitiveSchema }),
]);

/**
 * A trait weight source (Req 7.4, 7.12-7.17), one of four forms:
 * `{ field, scale }`, `{ fields: [a, b], combine: "difference", scale }`,
 * `{ fields: [a, ...], combine: "mean", scale }` (2 to 8 fields) and `{ const }` in [0, 1].
 * `scale: [from, to]` maps `from` to 0 and `to` to 1; `from > to` is a falling weight.
 * Checked by hand (as `JsonValueSchema` is) so every failure is exactly one issue with a stable
 * code at the path the curator wrote, instead of a union-wide message.
 */
export type TraitSource =
  | { field: string; scale: [number, number] }
  | { fields: [string, string]; combine: "difference"; scale: [number, number] }
  | { fields: string[]; combine: "mean"; scale: [number, number] }
  | { const: number };

const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function checkScale(scale: unknown, ctx: z.RefinementCtx): void {
  const at = ["scale"];
  if (!Array.isArray(scale) || scale.length !== 2) {
    addCustomIssue(ctx, "bad-scale", "scale must be [from, to], two finite numbers.", at);
  } else if (!isFiniteNumber(scale[0]) || !isFiniteNumber(scale[1])) {
    addCustomIssue(ctx, "bad-scale", "scale bounds must be finite numbers.", at);
  } else if (scale[0] === scale[1]) {
    addCustomIssue(ctx, "bad-scale", "scale bounds must differ.", at);
  }
}

function checkFieldPath(value: unknown, path: (string | number)[], ctx: z.RefinementCtx): void {
  const parsed = FieldPathSchema.safeParse(value);
  if (parsed.success) return;
  for (const issue of parsed.error.issues) {
    addCustomIssue(ctx, "invalid-value", issue.message, [...path, ...issue.path.map((s) => (typeof s === "number" ? s : String(s)))]);
  }
}

function checkTraitSource(value: unknown, ctx: z.RefinementCtx): void {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    addCustomIssue(ctx, "invalid-type", "A trait source must be an object.");
    return;
  }
  const keys = Object.keys(value);
  const has = (k: string) => keys.includes(k);
  const record = value as Record<string, unknown>;
  const forms = [has("const"), has("field"), has("fields") || has("combine")].filter(Boolean).length;
  if (forms !== 1) {
    addCustomIssue(
      ctx,
      "invalid-value",
      forms === 0 ? "A trait source needs field, fields or const." : "A trait source mixes forms.",
    );
    return;
  }
  const allowed = has("const") ? ["const"] : has("field") ? ["field", "scale"] : ["fields", "combine", "scale"];
  const unknown = keys.filter((k) => !allowed.includes(k));
  if (unknown.length > 0) {
    addCustomIssue(ctx, "invalid-value", `Unexpected keys in trait source: ${unknown.join(", ")}.`);
    return;
  }
  if (has("const")) {
    const c = record["const"];
    if (!isFiniteNumber(c) || c < 0 || c > 1) {
      addCustomIssue(ctx, "invalid-value", "const must be a number in [0, 1].", ["const"]);
    }
    return;
  }
  if (!has("scale")) {
    addCustomIssue(ctx, "invalid-value", "A trait source needs a scale.");
    return;
  }
  if (has("field")) {
    checkFieldPath(record["field"], ["field"], ctx);
    checkScale(record["scale"], ctx);
    return;
  }
  if (!has("fields") || !has("combine")) {
    addCustomIssue(ctx, "invalid-value", "fields and combine go together.");
    return;
  }
  const combine = record["combine"];
  const fields = record["fields"];
  if (combine !== "difference" && combine !== "mean") {
    addCustomIssue(ctx, "unknown-combine", 'combine must be "difference" or "mean".', ["combine"]);
  } else if (!Array.isArray(fields)) {
    addCustomIssue(ctx, "invalid-type", "fields must be an array of field paths.", ["fields"]);
  } else {
    const okCount = combine === "difference" ? fields.length === 2 : fields.length >= 2 && fields.length <= 8;
    if (!okCount) {
      addCustomIssue(
        ctx,
        "bad-fields-count",
        combine === "difference" ? "difference needs exactly 2 fields." : "mean needs 2 to 8 fields.",
        ["fields"],
      );
    } else {
      fields.forEach((f, i) => checkFieldPath(f, ["fields", i], ctx));
    }
  }
  checkScale(record["scale"], ctx);
}

export const TraitSourceSchema = z
  .unknown()
  .superRefine(checkTraitSource) as unknown as z.ZodType<TraitSource>;

export const InputSchema = z.strictObject({
  path: z.string().min(1), // relative to the app folder
  format: z.enum(["json", "jsonl", "csv"]),
  recordsAt: FieldPathSchema.optional(), // json only: path to the array of records
});

const TraitSourcesSchema = z.record(TraitIdSchema, TraitSourceSchema);

export const CardMapSchema = z.strictObject({
  id: FieldPathSchema,
  title: ValueSourceSchema,
  description: ValueSourceSchema.optional(),
  explanation: ValueSourceSchema.optional(),
  image: z
    .union([
      z.strictObject({ src: ValueSourceSchema, alt: ValueSourceSchema }),
      ValueSourceSchema, // shorthand for { src: <source>, alt: { const: "" } } (Req 7.9)
    ])
    .optional(),
  glyph: ValueSourceSchema.optional(),
  category: ValueSourceSchema.optional(),
  tags: FieldPathSchema.optional(),
  traits: TraitSourcesSchema.optional(),
  meta: z.record(IdSchema, ValueSourceSchema).optional(),
  expected: ValueSourceSchema.optional(),
  // meters mode: the amount each action adds to each meter
  meters: z
    .record(ActionIdSchema, z.record(MeterIdSchema, z.union([FieldPathSchema, z.strictObject({ const: MeterAmountSchema })])))
    .optional(),
  // meters mode: the lesson line of each action
  lessons: z.record(ActionIdSchema, ValueSourceSchema).optional(),
  source: z.strictObject({
    dataset: IdSchema,
    idField: FieldPathSchema,
    url: ValueSourceSchema.optional(),
  }),
});

export const CatalogMapSchema = CardMapSchema.pick({
  id: true,
  title: true,
  description: true,
  image: true,
  source: true,
}).extend({
  traits: TraitSourcesSchema.refine((r) => Object.keys(r).length > 0, {
    message: "A catalog item needs at least one trait.",
  }),
});

export const SelectSchema = z.strictObject({
  filter: RuleSchema.optional(), // over the RAW record
  balanceBy: z.union([z.literal("expected"), FieldPathSchema]).optional(), // over the mapped card
  size: z.number().int().min(1).max(1000),
  seed: z.number().int().min(0).max(0xffffffff),
  dedupeBy: FieldPathSchema.optional(), // over the mapped card
});

const CatalogSelectSchema = SelectSchema.partial({ size: true, seed: true });

const DeckConfigShape = z.strictObject({
  id: IdSchema,
  input: InputSchema,
  map: CardMapSchema,
  select: SelectSchema,
  catalog: z
    .strictObject({
      input: InputSchema,
      map: CatalogMapSchema,
      select: CatalogSelectSchema.optional(),
    })
    .optional(),
});

type DeckConfigShapeOutput = z.output<typeof DeckConfigShape>;

/** Cross-field checks of a deck config (Req 7.10, 7.11). */
export function deckConfigChecks(config: DeckConfigShapeOutput, ctx: z.RefinementCtx): void {
  const inputs: { input: DeckConfigShapeOutput["input"]; path: string[] }[] = [
    { input: config.input, path: ["input"] },
  ];
  if (config.catalog !== undefined) {
    inputs.push({ input: config.catalog.input, path: ["catalog", "input"] });
  }
  for (const { input, path } of inputs) {
    if (input.recordsAt !== undefined && input.format !== "json") {
      addCustomIssue(
        ctx,
        "records-at-format",
        `recordsAt only works with format "json", not "${input.format}".`,
        [...path, "recordsAt"],
      );
    }
  }
  if (config.catalog?.select?.balanceBy === "expected") {
    addCustomIssue(
      ctx,
      "catalog-balance-by-expected",
      'Catalog items carry no expected answer, so balanceBy cannot be "expected".',
      ["catalog", "select", "balanceBy"],
    );
  }
}

export const DeckConfigSchema = DeckConfigShape.superRefine(deckConfigChecks);

export type ValueSource = z.output<typeof ValueSourceSchema>;
export type Input = z.output<typeof InputSchema>;
export type CardMap = z.output<typeof CardMapSchema>;
export type CatalogMap = z.output<typeof CatalogMapSchema>;
export type Select = z.output<typeof SelectSchema>;
export type DeckConfig = z.output<typeof DeckConfigSchema>;
export type DeckConfigInput = z.input<typeof DeckConfigSchema>;
