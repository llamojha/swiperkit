// Domain-free meters config and deck (bar-1, bar-2, ...), for the meters tests of the UI package.
import {
  createEngine,
  parseAppConfig,
  parseDeck,
  type AppConfig,
  type Card,
  type Deck,
  type Engine,
  type FeedbackTiming,
  type Outcome,
  type SessionState,
  type Transition,
} from "../src/contract-stub";
import { makeCard } from "./fixtures";

const SCHEMA_VERSION = "0.1.0";

export type MetersFixtureOptions = {
  bars?: number;
  timing?: FeedbackTiming;
  /** Meter id -> side. Default: bar-1 ends at its minimum, bar-2 at its maximum, others are free. */
  endAt?: Record<string, "min" | "max" | "both">;
  noEnd?: boolean;
};

export const barId = (n: number): string => `bar-${n}`;

export function metersInput(opts: MetersFixtureOptions = {}): Record<string, unknown> {
  const bars = opts.bars ?? 3;
  const endAt = opts.endAt ?? (bars >= 2 ? { [barId(1)]: "min", [barId(2)]: "max" } : { [barId(1)]: "min" });
  return {
    schemaVersion: SCHEMA_VERSION,
    mode: "meters",
    deck: {
      id: "gamma-deck",
      input: { path: "data.json", format: "json" },
      map: {
        id: "id",
        title: "name",
        meters: Object.fromEntries(
          ["accept", "refuse"].map((a) => [a, Object.fromEntries(Array.from({ length: bars }, (_, i) => [barId(i + 1), `${a}_${i + 1}`]))]),
        ),
        source: { dataset: "fixture", idField: "id" },
      },
      select: { size: 20, seed: 1 },
    },
    order: { strategy: "sequential" },
    result: [{ strategy: "meter-summary" }],
    app: { id: "gamma", name: "Gamma", instruction: "Keep every bar in range." },
    actions: [
      { id: "refuse", label: "Refuse", direction: "left", key: "ArrowLeft" },
      { id: "accept", label: "Accept", direction: "right", key: "ArrowRight" },
    ],
    feedback: { timing: opts.timing ?? "inline" },
    theme: { id: "gamma", variants: [{ id: "haunted", label: "Haunted" }] },
    meters: {
      items: Array.from({ length: bars }, (_, i) => ({ id: barId(i + 1), label: `Bar ${i + 1}` })),
      ...(opts.noEnd ? {} : { endWhen: { at: endAt } }),
    },
  };
}

export function metersConfig(opts: MetersFixtureOptions = {}): AppConfig {
  const r = parseAppConfig(metersInput(opts));
  if (!r.ok) throw new Error(r.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return r.value;
}

/** `amounts[cardIndex]` is `{ accept, refuse }`, each a list of per-bar amounts (missing bars count as 0). */
export type CardAmounts = { accept: readonly number[]; refuse: readonly number[] };

export function metersDeckInput(bars: number, cards: readonly CardAmounts[]): Record<string, unknown> {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: "gamma-deck",
    cards: cards.map((c, i) =>
      makeCard(`m${i + 1}`, {
        title: `Case ${i + 1}`,
        meters: Object.fromEntries(
          (["accept", "refuse"] as const).map((a) => [a, Object.fromEntries(Array.from({ length: bars }, (_, b) => [barId(b + 1), c[a][b] ?? 0]))]),
        ),
      } as Partial<Card>),
    ),
  };
}

export function metersDeck(bars: number, cards: readonly CardAmounts[]): Deck {
  const r = parseDeck(metersDeckInput(bars, cards));
  if (!r.ok) throw new Error(r.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return r.value;
}

/** A small default deck: 4 cards, bar-1 moves by -/+10, other bars by 5. */
export const defaultAmounts = (bars: number): CardAmounts[] =>
  Array.from({ length: 4 }, () => ({
    accept: Array.from({ length: bars }, (_, b) => (b === 0 ? 10 : 5)),
    refuse: Array.from({ length: bars }, (_, b) => (b === 0 ? -10 : -5)),
  }));

/** The real core engine (the stub engine simulates the two older modes only). */
export function realEngine(config: AppConfig, deck: Deck): Engine {
  const r = createEngine({ config, deck });
  if (!r.ok) throw new Error(r.error.map((e) => e.message).join("; "));
  return r.value;
}

export function applied(t: Transition): { state: SessionState; outcome: Outcome | null } {
  if (!t.ok) throw new Error(`${t.error.code}: ${t.error.message}`);
  return t.value;
}
