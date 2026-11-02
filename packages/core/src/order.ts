import type { AppConfig, Card, CardId, Deck, SessionState } from "@swiperkit/schema";
import { readOwn } from "./own.js";
import { createRng, shuffle } from "./random.js";
import type { Registry } from "./registry.js";
import type { EngineError } from "./result.js";
import { resolvePath } from "./rules.js";

export interface Order {
  /** Queue at session start, in strategy base order (run once per session). */
  baseOrder(seed: number): CardId[];
  /** The id of the next card. It is always in `state.queue`; `undefined` only for an empty queue. */
  pick(state: SessionState): CardId | undefined;
}

export type OrderInput = {
  config: AppConfig;
  deck: Deck;
  registry: Registry;
  onDiagnostic?: ((d: EngineError) => void) | undefined;
};

/** Group key of algorithm B: the value at `by` (first element of an array), as a string. */
function groupKey(card: Card, by: string): string {
  const value = resolvePath(card, by);
  const first: unknown = Array.isArray(value) ? (value as unknown[])[0] : value;
  return String(first ?? "");
}

/** Algorithm B (balanced), design "Order strategies". */
export function balancedOrder(cards: readonly Card[], by: string): CardId[] {
  const groups: { key: string; ids: CardId[] }[] = [];
  for (const card of cards) {
    const key = groupKey(card, by);
    let group = groups.find((g) => g.key === key);
    if (group === undefined) {
      group = { key, ids: [] };
      groups.push(group);
    }
    group.ids.push(card.id);
  }
  const cursor = groups.map(() => 0);
  const remaining = (i: number): number => (groups[i]?.ids.length ?? 0) - (cursor[i] ?? 0);
  const out: CardId[] = [];
  let last: string | null = null;
  while (out.length < cards.length) {
    const open = groups.map((_, i) => i).filter((i) => remaining(i) > 0);
    const differ = open.filter((i) => groups[i]?.key !== last);
    const candidates = differ.length > 0 ? differ : open;
    let best = candidates[0] as number;
    for (const i of candidates) if (remaining(i) > remaining(best)) best = i; // ties keep group order
    const group = groups[best] as { key: string; ids: CardId[] };
    out.push(group.ids[cursor[best] as number] as CardId);
    cursor[best] = (cursor[best] as number) + 1;
    last = group.key;
  }
  return out;
}

/** Algorithm A, classification: the earliest queue card of the category with the lowest smoothed accuracy. */
function adaptiveClassification(state: SessionState, queue: readonly Card[], byId: ReadonlyMap<string, Card>): CardId {
  const stats = new Map<string, { seen: number; correct: number }>();
  for (const answer of state.answers) {
    const card = byId.get(answer.cardId);
    if (card === undefined) continue;
    const key = card.category ?? "";
    const s = stats.get(key) ?? { seen: 0, correct: 0 };
    s.seen += 1;
    if (answer.correct === true) s.correct += 1;
    stats.set(key, s);
  }
  let best: { id: CardId; acc: number; seen: number } | null = null;
  const done = new Set<string>();
  for (const card of queue) {
    const key = card.category ?? "";
    if (done.has(key)) continue; // the first queue card of a category is its representative
    done.add(key);
    const s = stats.get(key) ?? { seen: 0, correct: 0 };
    const acc = (s.correct + 1) / (s.seen + 2);
    // Ties: fewer seen, then the category of the earliest queue card (kept by strict comparison).
    if (best === null || acc < best.acc || (acc === best.acc && s.seen < best.seen)) {
      best = { id: card.id, acc, seen: s.seen };
    }
  }
  return (best as { id: CardId }).id;
}

/** Algorithm A, preference: the queue card weighing most on the least-exposed trait it carries. */
function adaptivePreference(state: SessionState, queue: readonly Card[], traits: readonly string[]): CardId {
  let chosen: string | undefined;
  let lowest = Infinity;
  for (const trait of traits) {
    if (!queue.some((c) => readOwn(c.traits, trait) !== undefined)) continue;
    const exposure = readOwn(state.exposure, trait) ?? 0;
    if (exposure < lowest) {
      lowest = exposure;
      chosen = trait;
    }
  }
  if (chosen === undefined) return (queue[0] as Card).id;
  let best: Card | undefined;
  let bestWeight = -Infinity;
  for (const card of queue) {
    const weight = readOwn(card.traits, chosen);
    if (weight !== undefined && weight > bestWeight) {
      best = card;
      bestWeight = weight;
    }
  }
  return (best as Card).id;
}

export function createOrder({ config, deck, registry, onDiagnostic }: OrderInput): Order {
  const order = config.order;
  const byId = new Map<string, Card>(deck.cards.map((c) => [c.id, c]));
  const ids = (): CardId[] => deck.cards.map((c) => c.id);
  const seedUsed = (seed: number): number => ("seed" in order && order.seed !== undefined ? order.seed : seed) >>> 0;
  const traits = (config.traits?.items ?? []).map((t) => t.id);
  const queueCards = (state: SessionState): Card[] =>
    state.queue.flatMap((id) => {
      const card = byId.get(id);
      return card === undefined ? [] : [card];
    });
  const first = (state: SessionState): CardId | undefined => state.queue[0];

  switch (order.strategy) {
    case "sequential":
      return { baseOrder: ids, pick: first };
    case "shuffle":
      return { baseOrder: (seed) => shuffle(ids(), createRng(seedUsed(seed))), pick: first };
    case "balanced":
      return { baseOrder: () => balancedOrder(deck.cards, order.by), pick: first };
    case "adaptive":
      return {
        baseOrder: (seed) => shuffle(ids(), createRng(seedUsed(seed))),
        pick: (state) => {
          const queue = queueCards(state);
          if (queue.length === 0) return first(state);
          return config.mode === "classification"
            ? adaptiveClassification(state, queue, byId)
            : adaptivePreference(state, queue, traits);
        },
      };
    case "custom": {
      const name = order.name;
      return {
        baseOrder: ids,
        pick: (state) => {
          const fallback = first(state);
          if (fallback === undefined) return undefined;
          const selector = registry.selectors === undefined ? undefined : readOwn(registry.selectors, name);
          const invalid = (reason: string): CardId => {
            onDiagnostic?.({
              code: "invalid-selection",
              message: `Custom selector "${name}" ${reason}; the first queued card was used.`,
              details: { selector: name },
            });
            return fallback;
          };
          if (typeof selector !== "function") return invalid("is not registered");
          let chosen: unknown;
          try {
            // The selector gets copies, so it cannot change engine state through its inputs (Req 14.3).
            chosen = selector(
              structuredClone({ queue: queueCards(state), state, seed: seedUsed(state.seed), step: state.answers.length }),
            );
          } catch {
            return invalid("threw");
          }
          return typeof chosen === "string" && state.queue.includes(chosen)
            ? chosen
            : invalid("returned an id that is not in the queue");
        },
      };
    }
  }
}
