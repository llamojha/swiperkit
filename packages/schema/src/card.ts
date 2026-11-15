import { z } from "zod";
import {
  ActionIdSchema,
  CardIdSchema,
  IdSchema,
  JsonPrimitiveSchema,
  TraitIdSchema,
  addCustomIssue,
} from "./primitives.js";
import { MeterAmountSchema, MeterIdSchema } from "./meters.js";
import { SchemaVersionSchema } from "./version.js";

// alt "" means decorative (Req 8.7)
const ImageSchema = z.strictObject({ src: z.string().min(1).max(2048), alt: z.string().max(300) });

const SourceRefSchema = z.strictObject({
  dataset: IdSchema,
  id: z.string().min(1).max(256),
  url: z.string().max(2048).optional(),
});

const TraitWeightsSchema = z.record(TraitIdSchema, z.number().min(0).max(1));

export const CardSchema = z.strictObject({
  id: CardIdSchema,
  title: z.string().min(1).max(200),
  description: z.string().max(500).optional(),
  explanation: z.string().max(1000).optional(),
  image: ImageSchema.optional(),
  glyph: z.string().min(1).max(16).optional(),
  category: z.string().min(1).max(64).optional(),
  tags: z.array(z.string().min(1).max(64)).max(32).default([]),
  traits: TraitWeightsSchema.default({}),
  meta: z.record(IdSchema, JsonPrimitiveSchema).default({}),
  expected: ActionIdSchema.optional(),
  // meters mode: absent unless set, so the bytes of every existing deck stay the same
  meters: z.record(ActionIdSchema, z.record(MeterIdSchema, MeterAmountSchema)).optional(),
  // meters mode: one authored line per action, shown on the end screen
  lessons: z.record(ActionIdSchema, z.string().min(1).max(300)).optional(),
  actions: z
    .array(ActionIdSchema)
    .min(1)
    .max(4)
    .superRefine((ids, ctx) => {
      const seen = new Set<string>();
      ids.forEach((id, i) => {
        if (seen.has(id)) addCustomIssue(ctx, "duplicate-id", `Duplicate action "${id}".`, [i]);
        seen.add(id);
      });
    })
    .optional(),
  source: SourceRefSchema,
});

export const CatalogItemSchema = z.strictObject({
  id: CardIdSchema,
  title: z.string().min(1).max(200),
  description: z.string().max(500).optional(),
  image: ImageSchema.optional(),
  traits: TraitWeightsSchema.refine((r) => Object.keys(r).length > 0, {
    message: "A catalog item needs at least one trait.",
  }),
  source: SourceRefSchema,
});

function checkUniqueIds(
  items: readonly { id: string }[],
  section: string,
  ctx: z.RefinementCtx,
): void {
  const seen = new Set<string>();
  items.forEach((item, i) => {
    if (seen.has(item.id)) {
      addCustomIssue(ctx, "duplicate-id", `Duplicate id "${item.id}" in ${section}.`, [
        section,
        i,
        "id",
      ]);
    }
    seen.add(item.id);
  });
}

export const DeckSchema = z
  .strictObject({
    schemaVersion: SchemaVersionSchema,
    id: IdSchema,
    cards: z.array(CardSchema).max(1000),
    catalog: z.array(CatalogItemSchema).max(1000).optional(),
    build: z.strictObject({ seed: z.number().int(), size: z.number().int() }).optional(), // no timestamps: builds stay byte-identical
  })
  .superRefine((deck, ctx) => {
    checkUniqueIds(deck.cards, "cards", ctx);
    if (deck.catalog !== undefined) checkUniqueIds(deck.catalog, "catalog", ctx);
  });

export type Card = z.output<typeof CardSchema>;
export type CatalogItem = z.output<typeof CatalogItemSchema>;
export type Deck = z.output<typeof DeckSchema>;
