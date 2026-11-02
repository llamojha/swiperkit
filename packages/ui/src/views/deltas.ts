import type { AppConfig, Card, TraitId, TraitScore } from "../contract-stub";

/** How long a change value such as "+12" stays on screen (ms). Mirrors `--sk-motion-delta-hold`. */
export const DELTA_HOLD_MS = 1700;

const UNSEEN_PERCENT = 50;
const MINUS = "\u2212"; // true minus sign

export type TraitDelta = { trait: TraitId; value: number };

/**
 * Change in rounded percent for each trait the answered card carries (weight > 0), in trait
 * declaration order. An unseen `before` counts as 50 (Req 13.3).
 */
export function computeDeltas(input: {
  traits: Pick<NonNullable<AppConfig["traits"]>, "items"> | undefined;
  card: Pick<Card, "traits">;
  before: readonly TraitScore[] | null;
  after: readonly TraitScore[];
}): TraitDelta[] {
  const out: TraitDelta[] = [];
  for (const def of input.traits?.items ?? []) {
    if ((input.card.traits[def.id] ?? 0) <= 0) continue;
    const after = input.after.find((t) => t.trait === def.id);
    if (!after) continue;
    const b = input.before?.find((t) => t.trait === def.id);
    const beforePercent = b !== undefined && b.seen ? b.percent : UNSEEN_PERCENT;
    out.push({ trait: def.id, value: after.percent - beforePercent });
  }
  return out;
}

/** "+12", "\u22126" (true minus), "0". */
export function formatDelta(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `${MINUS}${Math.abs(value)}`;
  return "0";
}

export type DeltaTone = "good" | "bad" | "muted";
export function deltaTone(value: number): DeltaTone {
  return value > 0 ? "good" : value < 0 ? "bad" : "muted";
}
