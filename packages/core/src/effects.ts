import { JsonValueSchema } from "@swiperkit/schema";
import type { ActionId, Card, Effect, SessionState, TraitId } from "@swiperkit/schema";
import { ensureOwn, readOwn, setOwn } from "./own.js";
import type { Registry } from "./registry.js";
import { err, ok } from "./result.js";
import type { Result } from "./result.js";
import { resolvePath } from "./rules.js";

export type EffectContext = {
  card: Card;
  actionId: ActionId;
  /** `null` in preference mode. */
  correct: boolean | null;
  /** Tally key: `"correct" | "wrong"` in classification, the action id in preference (Req 5.2). */
  key: string;
  /** Declared traits, in declaration order. */
  traits: readonly TraitId[];
  registry: Registry;
};

export type AppliedEffects = {
  /** A fresh state: the input is never touched. `answers`, `queue` and `phase` are the caller's. */
  state: SessionState;
  pointsDelta: number;
  traitDeltas: { trait: TraitId; delta: number }[];
  review: boolean;
};

/** `-0` becomes `0` so snapshots and deep equality never see a negative zero (N7). */
const norm = (n: number): number => (n === 0 ? 0 : n);

function failure(effect: string, message: string): Result<never> {
  return err({
    code: "custom-function-failed",
    message,
    details: { effect },
  });
}

function applyCustom(
  work: SessionState,
  effect: Extract<Effect, { custom: string }>,
  before: SessionState,
  ctx: EffectContext,
): Result<void> {
  const name = effect.custom;
  const fns = ctx.registry.effects;
  const fn = fns !== undefined ? readOwn(fns, name) : undefined;
  if (typeof fn !== "function") return failure(name, `Custom effect "${name}" is not registered.`);
  let value: unknown;
  try {
    // The function gets copies, so it cannot change engine state through its inputs (Req 14.3).
    value = fn(
      structuredClone({
        prev: readOwn(before.custom, name),
        card: ctx.card,
        actionId: ctx.actionId,
        correct: ctx.correct,
        args: effect.args,
        state: before,
      }),
    );
  } catch (error) {
    return failure(name, `Custom effect "${name}" threw: ${error instanceof Error ? error.message : String(error)}`);
  }
  const parsed = JsonValueSchema.safeParse(value);
  if (!parsed.success) return failure(name, `Custom effect "${name}" returned a value that is not JSON.`);
  // Copy, so the state never aliases an object the custom function still holds.
  setOwn(work.custom, name, structuredClone(parsed.data));
  return ok(undefined);
}

/**
 * Applies one effect list, left to right, on a working copy (design "Effects"), then adds the
 * card's trait weights to `exposure` whatever the action (Req 5.3). A failing custom effect fails
 * the whole transition (Req 5.4); `before` is never mutated.
 */
export function applyEffects(
  before: SessionState,
  effects: readonly Effect[],
  ctx: EffectContext,
): Result<AppliedEffects> {
  const copies = structuredClone({
    tallies: before.tallies,
    flags: before.flags,
    profile: before.profile,
    exposure: before.exposure,
    custom: before.custom,
  });
  const work: SessionState = { ...before, ...copies, review: [...before.review] };
  const { card } = ctx;
  let pointsDelta = 0;
  let review = false;
  const deltas = new Map<TraitId, number>();

  for (const effect of effects) {
    if ("score" in effect) {
      work.points = norm(work.points + effect.score);
      pointsDelta = norm(pointsDelta + effect.score);
    } else if ("streak" in effect) {
      if (effect.streak === "increment") {
        work.streak += 1;
        work.bestStreak = Math.max(work.bestStreak, work.streak);
      } else {
        work.streak = 0;
      }
    } else if ("tally" in effect) {
      const value = resolvePath(card, effect.tally);
      for (const item of Array.isArray(value) ? (value as unknown[]) : [value]) {
        if (typeof item === "string" || (typeof item === "number" && Number.isFinite(item))) {
          const byValue = ensureOwn<Record<string, Record<string, number>>>(work.tallies, effect.tally, () => ({}));
          const counts = ensureOwn<Record<string, number>>(byValue, String(item), () => ({}));
          setOwn(counts, ctx.key, (readOwn(counts, ctx.key) ?? 0) + 1);
        }
      }
    } else if ("review" in effect) {
      review = true;
      if (!work.review.includes(card.id)) work.review.push(card.id);
    } else if ("traits" in effect) {
      for (const trait of ctx.traits) {
        const weight = readOwn(card.traits, trait);
        if (weight === undefined) continue;
        const delta = norm(effect.traits * weight);
        setOwn(work.profile, trait, norm((readOwn(work.profile, trait) ?? 0) + delta));
        deltas.set(trait, norm((deltas.get(trait) ?? 0) + delta));
      }
    } else if ("flag" in effect) {
      const ids = ensureOwn<string[]>(work.flags, effect.flag, () => []);
      if (!ids.includes(card.id)) ids.push(card.id);
    } else {
      const applied = applyCustom(work, effect, before, ctx);
      if (!applied.ok) return applied;
    }
  }

  for (const trait of ctx.traits) {
    const weight = readOwn(card.traits, trait);
    if (weight !== undefined) {
      setOwn(work.exposure, trait, norm((readOwn(work.exposure, trait) ?? 0) + weight));
    }
  }

  const traitDeltas = ctx.traits.flatMap((trait) => {
    const delta = deltas.get(trait) ?? 0;
    return delta === 0 ? [] : [{ trait, delta }];
  });
  return ok({ state: work, pointsDelta, traitDeltas, review });
}
