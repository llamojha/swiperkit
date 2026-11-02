import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { stringifyDeck } from "@swiperkit/schema";
import type { AppConfig, Deck } from "@swiperkit/schema";
import { arbActionSequence, arbAppConfig, arbDeckFor, arbRecord, arbRule } from "@swiperkit/schema/testing";
import { play } from "../test/play.js";
import { createEngine, createRng, evaluateRule, resolveExpected, shuffle } from "./index.js";
import type { Registry } from "./index.js";

const ORDERS = [
  { strategy: "sequential" },
  { strategy: "shuffle" },
  { strategy: "balanced", by: "category" },
  { strategy: "adaptive" },
  { strategy: "custom", name: "pickLast" },
] as const;

/** Registered in the test: always selects the last queued card. */
const registry: Registry = {
  selectors: { pickLast: ({ queue }) => queue[queue.length - 1]?.id ?? "" },
};

type Scenario = { config: AppConfig; deck: Deck; ids: string[]; seed: number };

/** Any config with any order strategy, a matching deck, and a sequence that may overrun the deck. */
const arbScenario: fc.Arbitrary<Scenario> = fc
  .tuple(arbAppConfig(), fc.constantFrom(...ORDERS))
  .chain(([base, order]) => {
    const config = { ...base, order } as AppConfig;
    return arbDeckFor(config).chain((deck) =>
      fc
        .record({ ids: arbActionSequence(config, deck), seed: fc.integer({ min: 0, max: 0xffffffff }) })
        .map(({ ids, seed }) => ({ config, deck, ids, seed })),
    );
  });

function build(config: AppConfig, deck: Deck) {
  const created = createEngine({ config, deck, registry });
  if (!created.ok) throw new Error(`generated pair rejected: ${JSON.stringify(created.error)}`);
  return created.value;
}

describe("serialize then restore is lossless (Req 17.7, 12.3)", () => {
  it("every state reached by an arbitrary sequence survives the round trip", () => {
    fc.assert(
      fc.property(arbScenario, ({ config, deck, ids, seed }) => {
        const engine = build(config, deck);
        for (const state of play(engine, seed, ids).states) {
          const raw = engine.serialize(state);
          expect(engine.serialize(state)).toBe(raw);
          expect(engine.restore(raw)).toEqual({ ok: true, value: state });
        }
      }),
    );
  });
});

describe("the same input sequence produces the same result (Req 17.6, N1)", () => {
  it("two engines agree on states, outcomes and results for every order strategy", () => {
    fc.assert(
      fc.property(arbScenario, ({ config, deck, ids, seed }) => {
        const a = build(config, deck);
        const b = build(config, deck);
        const first = play(a, seed, ids);
        const second = play(b, seed, ids);
        expect(second.transitions).toEqual(first.transitions);
        expect(second.states).toEqual(first.states);
        const last = first.states.at(-1);
        if (last === undefined) throw new Error("no state");
        expect(b.getResult(last)).toEqual(a.getResult(last));
        expect(b.traitScores(last)).toEqual(a.traitScores(last));
        expect(b.serialize(last)).toBe(a.serialize(last));
      }),
    );
  });
});

describe("deck build primitives are deterministic (Req 17.9, 16.1, 16.2)", () => {
  const arbSeed = fc.integer({ min: 0, max: 0xffffffff });

  it("createRng gives the same stream for the same seed", () => {
    fc.assert(
      fc.property(arbSeed, fc.integer({ min: 0, max: 64 }), (seed, n) => {
        const draw = () => {
          const rng = createRng(seed);
          return Array.from({ length: n }, () => rng());
        };
        expect(draw()).toEqual(draw());
      }),
    );
  });

  it("shuffle is repeatable and a permutation that leaves its input alone", () => {
    fc.assert(
      fc.property(arbSeed, fc.array(fc.integer({ min: -50, max: 50 })), (seed, items) => {
        const copy = [...items];
        const one = shuffle(items, createRng(seed));
        const two = shuffle(items, createRng(seed));
        expect(one).toEqual(two);
        expect(items).toEqual(copy);
        expect([...one].sort((x, y) => x - y)).toEqual([...items].sort((x, y) => x - y));
      }),
    );
  });

  it("evaluateRule gives the same answer twice", () => {
    fc.assert(
      fc.property(arbRule(), arbRecord(), (rule, record) => {
        expect(evaluateRule(rule, record)).toBe(evaluateRule(rule, record));
      }),
    );
  });

  it("resolveExpected and stringifyDeck give the same output twice", () => {
    const arbPair = arbAppConfig().chain((config) => arbDeckFor(config, { max: 10 }).map((deck) => ({ config, deck })));
    fc.assert(
      fc.property(arbPair, ({ config, deck }) => {
        expect(stringifyDeck(deck)).toBe(stringifyDeck(deck));
        const expected = config.mode === "classification" ? config.expected : ({ from: "card" } as const);
        for (const c of deck.cards) {
          expect(resolveExpected(expected, c)).toEqual(resolveExpected(expected, c));
        }
      }),
    );
  });
});
