import { z } from "zod";
import {
  ActionIdSchema,
  CardIdSchema,
  FieldPathSchema,
  FunctionNameSchema,
  IdSchema,
  JsonValueSchema,
  TraitIdSchema,
} from "./primitives.js";
import { MeterIdSchema } from "./meters.js";
import { SchemaVersionSchema } from "./version.js";

// z.number() rejects NaN and +-Infinity in Zod 4, so every number below is finite (Req 15.2).
const Num = z.number();
const Count = z.number().int().min(0);

/** What one action did; the UI builds feedback text from it. */
export const OutcomeSchema = z.strictObject({
  cardId: CardIdSchema,
  actionId: ActionIdSchema,
  step: z.number().int().min(1),
  correct: z.boolean().nullable(),
  expected: ActionIdSchema.nullable(),
  pointsDelta: Num,
  points: Num,
  streak: Count,
  traitDeltas: z.array(z.strictObject({ trait: TraitIdSchema, delta: Num })),
  review: z.boolean(),
  explanation: z.string().nullable(),
  meterDeltas: z.array(z.strictObject({ meter: MeterIdSchema, delta: z.number().int() })).optional(), // meters mode only
});

/** The engine session state (meaning: swiper-core design, "Session state"). */
export const SessionStateSchema = z.strictObject({
  format: z.literal(1),
  appId: IdSchema,
  deckId: IdSchema,
  seed: z.number().int().min(0).max(0xffffffff),
  phase: z.enum(["answering", "feedback", "complete"]),
  queue: z.array(CardIdSchema),
  current: CardIdSchema.nullable(),
  answers: z.array(
    z.strictObject({ cardId: CardIdSchema, actionId: ActionIdSchema, correct: z.boolean().nullable() }),
  ),
  points: Num,
  streak: Count,
  bestStreak: Count,
  tallies: z.record(FieldPathSchema, z.record(z.string(), z.record(z.string(), Count))),
  review: z.array(CardIdSchema),
  flags: z.record(IdSchema, z.array(CardIdSchema)),
  profile: z.record(TraitIdSchema, Num),
  exposure: z.record(TraitIdSchema, z.number().min(0)),
  custom: z.record(FunctionNameSchema, JsonValueSchema),
  lastOutcome: OutcomeSchema.nullable(),
  // meters mode only; written by the engine only in that mode, so other modes serialise as before
  meters: z.record(MeterIdSchema, z.number().int()).optional(),
  ended: z.strictObject({ meter: MeterIdSchema, side: z.enum(["min", "max"]) }).optional(),
});

/** The `localStorage` envelope: untrusted input, validated at load (Req 15.1). */
export const SessionSnapshotSchema = z.strictObject({
  kind: z.literal("swiperkit-session"),
  schemaVersion: SchemaVersionSchema,
  fingerprint: z.string().regex(/^[0-9a-f]{8}$/),
  state: SessionStateSchema,
});

export type Outcome = z.output<typeof OutcomeSchema>;
export type SessionState = z.output<typeof SessionStateSchema>;
export type SessionSnapshot = z.output<typeof SessionSnapshotSchema>;
