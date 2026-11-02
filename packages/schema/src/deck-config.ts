import { z } from "zod";
import {
  FieldPathSchema,
  IdSchema,
  JsonPrimitiveSchema,
  TraitIdSchema,
  addCustomIssue,
} from "./primitives.js";
import { RuleSchema } from "./rule.js";

const Num = z.number();

/** Where a value comes from: a field path, a `{path}` template, or a constant. */
export const ValueSourceSchema = z.union([
  FieldPathSchema,
  z.strictObject({ template: z.string().min(1).max(500) }),
  z.strictObject({ const: JsonPrimitiveSchema }),
]);

/** A trait weight source: a scaled numeric field, or a constant in [0, 1]. */
export const TraitSourceSchema = z.union([
  z.strictObject({
    field: FieldPathSchema,
    scale: z.tuple([Num, Num]).refine(([min, max]) => min < max, {
      message: "scale needs min < max.",
    }),
  }),
  z.strictObject({ const: z.number().min(0).max(1) }),
]);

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
export type TraitSource = z.output<typeof TraitSourceSchema>;
export type Input = z.output<typeof InputSchema>;
export type CardMap = z.output<typeof CardMapSchema>;
export type CatalogMap = z.output<typeof CatalogMapSchema>;
export type Select = z.output<typeof SelectSchema>;
export type DeckConfig = z.output<typeof DeckConfigSchema>;
export type DeckConfigInput = z.input<typeof DeckConfigSchema>;
