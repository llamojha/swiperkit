import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { AppConfig, Deck } from "@swiperkit/schema";
import { arbActionSequence, arbAppConfig, arbDeckFor } from "@swiperkit/schema/testing";
import { createEngine } from "./index.js";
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

describe("every strategy presents each card once (Req 8.6)", () => {
  it("answered ids are a permutation of the deck ids", () => {
    fc.assert(
      fc.property(arbScenario, ({ config, deck, ids, seed }) => {
        const created = createEngine({ config, deck, registry });
        if (!created.ok) throw new Error(`generated pair rejected: ${JSON.stringify(created.error)}`);
        const engine = created.value;
        let state = engine.createSession({ seed });
        const presented: string[] = [];
        // Plays until the deck is exhausted; a generated id that is not allowed on the card is
        // replaced by the first available action, so every step answers the current card.
        for (let step = 0; state.phase !== "complete"; step++) {
          if (state.phase === "feedback") {
            const advanced = engine.advance(state);
            if (!advanced.ok) throw new Error(advanced.error.message);
            state = advanced.value.state;
            continue;
          }
          presented.push(state.current ?? "");
          const available = engine.availableActions(state).map((a) => a.id);
          const wanted = ids[step % Math.max(ids.length, 1)] ?? "";
          const actionId = available.includes(wanted) ? wanted : (available[0] ?? "");
          const next = engine.applyAction(state, actionId);
          if (!next.ok) throw new Error(next.error.message);
          state = next.value.state;
        }
        expect(presented).toHaveLength(deck.cards.length);
        expect([...presented].sort()).toEqual(deck.cards.map((c) => c.id).sort());
        expect(state.answers.map((a) => a.cardId).sort()).toEqual(presented.slice().sort());
      }),
    );
  });
});
