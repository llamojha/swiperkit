import type { Card, MetersModeConfig } from "@swiperkit/schema";
import { readOwn } from "./own.js";

export type MeterEnd = { meter: string; side: "min" | "max" };
export type MeterStep = { meters: Record<string, number>; deltas: { meter: string; delta: number }[] };
export type ReplayStep = { cardId: string; actionId: string; applied: number[]; ended: MeterEnd | null };

/** `-0` becomes `0` so snapshots and deep equality never see a negative zero. */
const norm = (n: number): number => (n === 0 ? 0 : n);

/**
 * One answer on the meters: `next = clamp(prev + amount, min, max)` per meter in declaration order.
 * Total: a missing card or amount counts as 0 here (the deck check rejects such decks, so a valid
 * engine never reads one). `deltas` lists the non-zero applied changes.
 */
export function applyMeterStep(
  config: MetersModeConfig,
  current: Readonly<Record<string, number>>,
  card: Card | undefined,
  actionId: string,
): MeterStep {
  const row = card?.meters === undefined ? undefined : readOwn(card.meters, actionId);
  const meters: Record<string, number> = {};
  const deltas: { meter: string; delta: number }[] = [];
  for (const m of config.meters.items) {
    const prev = readOwn(current, m.id) ?? m.start;
    const amount = row === undefined ? 0 : (readOwn(row, m.id) ?? 0);
    const next = norm(Math.min(m.max, Math.max(m.min, prev + amount)));
    meters[m.id] = next;
    if (next !== prev) deltas.push({ meter: m.id, delta: norm(next - prev) });
  }
  return { meters, deltas };
}

/** The first meter, in declaration order, that sits on a listed loss side; `null` when none does. */
export function endedBy(config: MetersModeConfig, meters: Readonly<Record<string, number>>): MeterEnd | null {
  const at = config.meters.endWhen?.at;
  if (at === undefined) return null;
  for (const m of config.meters.items) {
    const side = readOwn(at, m.id);
    const value = readOwn(meters, m.id);
    if (side === undefined || value === undefined) continue;
    if (value === m.min && side !== "max") return { meter: m.id, side: "min" };
    if (value === m.max && side !== "min") return { meter: m.id, side: "max" };
  }
  return null;
}

/**
 * Recomputes the meters from the answers alone. It does not stop at an end: the caller checks that
 * only the last step may end. `applied` is indexed by declaration order.
 */
export function replay(
  config: MetersModeConfig,
  cardById: ReadonlyMap<string, Card>,
  answers: readonly { cardId: string; actionId: string }[],
): { meters: Record<string, number>; steps: ReplayStep[] } {
  let meters: Record<string, number> = Object.fromEntries(config.meters.items.map((m) => [m.id, m.start]));
  const steps: ReplayStep[] = [];
  for (const answer of answers) {
    const before = meters;
    const step = applyMeterStep(config, before, cardById.get(answer.cardId), answer.actionId);
    meters = step.meters;
    steps.push({
      cardId: answer.cardId,
      actionId: answer.actionId,
      applied: config.meters.items.map((m) => norm((readOwn(meters, m.id) ?? 0) - (readOwn(before, m.id) ?? 0))),
      ended: endedBy(config, meters),
    });
  }
  return { meters, steps };
}
