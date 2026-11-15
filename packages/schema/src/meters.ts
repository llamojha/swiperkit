import { z } from "zod";
import { ActionIdSchema } from "./primitives.js";

/** A meter id uses the same pattern as action and trait ids. */
export const MeterIdSchema = ActionIdSchema;

const Whole = z.number().int().min(-1000).max(1000);

/** One bar. `start` defaults to the midpoint of the range; range and start checks live in the app config. */
export const MeterDefSchema = z
  .strictObject({
    id: MeterIdSchema,
    label: z.string().min(1).max(40),
    description: z.string().max(200).optional(),
    icon: z
      .string()
      .regex(/^[a-z][a-z0-9-]{0,31}$/)
      .optional(), // a lookup key for the app's stat icon slot, never a path or markup
    start: Whole.optional(),
    min: Whole.default(0),
    max: Whole.default(100),
  })
  .transform((m) => ({ ...m, start: m.start ?? Math.floor((m.min + m.max) / 2) }));

export const EndSideSchema = z.enum(["min", "max", "both"]);

export const MetersSchema = z.strictObject({
  items: z.array(MeterDefSchema).min(1).max(24),
  endWhen: z
    .strictObject({
      at: z.record(MeterIdSchema, EndSideSchema).refine((r) => Object.keys(r).length >= 1, {
        message: "endWhen.at needs at least one meter.",
      }),
    })
    .optional(),
});

/** A whole amount a card adds to a meter. */
export const MeterAmountSchema = Whole;

export type MeterDef = z.output<typeof MeterDefSchema>;
export type EndSide = z.output<typeof EndSideSchema>;
export type MetersConfig = z.output<typeof MetersSchema>;
