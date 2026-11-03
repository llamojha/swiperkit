import { z } from "zod";
import { FieldPathSchema, FunctionNameSchema, IdSchema, JsonValueSchema } from "./primitives.js";

export const EFFECT_PRIMITIVES = [
  "score",
  "streak",
  "tally",
  "review",
  "traits",
  "flag",
  "custom",
] as const;

export const EffectSchema = z.union([
  z.strictObject({ score: z.number() }),
  z.strictObject({ streak: z.enum(["increment", "reset"]) }),
  z.strictObject({ tally: FieldPathSchema }),
  z.strictObject({ review: z.literal(true) }),
  z.strictObject({ traits: z.number().min(-1).max(1) }),
  z.strictObject({ flag: IdSchema }),
  z.strictObject({ custom: FunctionNameSchema, args: JsonValueSchema.optional() }),
]);

export type Effect = z.output<typeof EffectSchema>;
