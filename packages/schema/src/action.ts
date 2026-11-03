import { z } from "zod";
import { ActionIdSchema } from "./primitives.js";

export const DirectionSchema = z.enum(["left", "right", "up", "down"]);
/** Keys that drive focus and the feedback "Next" control. */
export const RESERVED_KEYS = ["Enter", " ", "Tab", "Escape"] as const;

export const ActionSchema = z.strictObject({
  id: ActionIdSchema,
  label: z.string().min(1).max(40), // user-facing, plain words
  direction: DirectionSchema,
  key: z.string().min(1).max(20), // KeyboardEvent.key, e.g. "ArrowLeft"
  hint: z.string().max(80).optional(), // optional longer accessible description
});

export type Direction = z.output<typeof DirectionSchema>;
export type Action = z.output<typeof ActionSchema>;
