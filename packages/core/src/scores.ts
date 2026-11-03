import type { AppConfig, ResultStrategyConfig, SessionState, TraitId } from "@swiperkit/schema";
import { readOwn } from "./own.js";

/**
 * One declared trait's normalised score (ADR 0002). `seen` is `exposure > 0`. An unseen trait
 * reports `score: 0.5` and `percent: 50` so score vectors stay numeric; the UI shows "not seen yet".
 */
export type TraitScore = {
  trait: TraitId;
  label: string;
  raw: number;
  exposure: number;
  seen: boolean;
  score: number;
  percent: number;
};

export type Archetype = { kind: "single" | "blend" | "fallback"; traits: TraitId[]; name: string };

export type TraitProfileStrategy = Extract<ResultStrategyConfig, { strategy: "trait-profile" }>;

/** Guards float rounding only; the score is inside `[0, 1]` by construction (invariant 5). */
export function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/**
 * `score = seen ? clamp01(0.5 + 0.5 × profile / (exposure + prior)) : 0.5`, one entry per declared
 * trait in declaration order. The division is skipped for unseen traits, so `prior = 0` is safe.
 */
export function traitScores(config: AppConfig, state: SessionState): readonly TraitScore[] {
  const prior = config.traits?.prior ?? 1;
  return (config.traits?.items ?? []).map((item): TraitScore => {
    const raw = readOwn(state.profile, item.id) ?? 0;
    const exposure = readOwn(state.exposure, item.id) ?? 0;
    const seen = exposure > 0;
    const score = seen ? clamp01(0.5 + (0.5 * raw) / (exposure + prior)) : 0.5;
    return { trait: item.id, label: item.label, raw, exposure, seen, score, percent: Math.round(100 * score) };
  });
}

/**
 * Picks the archetype (Req 11.4). Traits are ranked by score descending, ties by declaration order.
 * `fallback` when the top score is `<= 0.5`; a blend when the top two are closer than `blendGap`
 * and `blends["a+b"]` exists (ids in declaration order); otherwise the top trait's own name.
 */
export function selectArchetype(scores: readonly TraitScore[], strategy: TraitProfileStrategy): Archetype {
  const fallback: Archetype = { kind: "fallback", traits: [], name: strategy.fallback };
  const ranked = scores.map((s, order) => ({ s, order })).sort((a, b) => b.s.score - a.s.score || a.order - b.order);
  const top = ranked[0];
  if (top === undefined || top.s.score <= 0.5) return fallback;

  const second = ranked[1];
  if (second !== undefined && top.s.score - second.s.score < strategy.blendGap) {
    const [a, b] = top.order < second.order ? [top.s.trait, second.s.trait] : [second.s.trait, top.s.trait];
    const name = strategy.blends === undefined ? undefined : readOwn(strategy.blends, `${a}+${b}`);
    if (name !== undefined) return { kind: "blend", traits: [a, b], name };
  }
  const name = readOwn(strategy.archetypes, top.s.trait);
  return name === undefined ? fallback : { kind: "single", traits: [top.s.trait], name };
}
