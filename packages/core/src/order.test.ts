import { describe, expect, it } from "vitest";
import type { AppConfig, Deck, SessionState } from "@swiperkit/schema";
import { card as plainCard, classificationConfig, deckOf, engineFor, preferenceConfig } from "../test/fixtures.js";
import { createEngine, createRng, shuffle } from "./index.js";
import type { EngineError, Registry } from "./index.js";
import { balancedOrder, createOrder } from "./order.js";

/** Classification cards need an expected action; `plainCard` is for preference decks. */
const card = (id: string, extra: Record<string, unknown> = {}) => plainCard(id, { expected: "yes", ...extra });
const cardIds = (n: number): string[] => Array.from({ length: n }, (_, i) => `c${i + 1}`);

/** Plays a session with the first available action and returns the ids in presentation order. */
function presented(config: AppConfig, deck: Deck, seed: number, registry?: Registry): string[] {
  const engine = engineFor(config, deck, registry);
  let state = engine.createSession({ seed });
  const seen: string[] = [];
  while (state.phase !== "complete") {
    if (state.phase === "feedback") {
      const advanced = engine.advance(state);
      if (!advanced.ok) throw new Error(advanced.error.message);
      state = advanced.value.state;
      continue;
    }
    seen.push(state.current ?? "");
    const next = engine.applyAction(state, engine.availableActions(state)[0]?.id ?? "");
    if (!next.ok) throw new Error(next.error.message);
    state = next.value.state;
  }
  return seen;
}

describe("sequential and shuffle (Req 8.1, 8.2)", () => {
  const ids = cardIds(8);
  const deck = deckOf(ids.map((id) => card(id)));

  it("presents sequential cards in deck order", () => {
    expect(presented(classificationConfig({ order: { strategy: "sequential" } }), deck, 5)).toEqual(ids);
  });

  it("shuffles with createRng(session seed) when order.seed is absent", () => {
    const config = classificationConfig({ order: { strategy: "shuffle" } });
    expect(presented(config, deck, 7)).toEqual(shuffle(ids, createRng(7)));
    expect(presented(config, deck, 7)).toEqual(presented(config, deck, 7));
  });

  it("lets order.seed win over the session seed", () => {
    const config = classificationConfig({ order: { strategy: "shuffle", seed: 99 } });
    expect(presented(config, deck, 1)).toEqual(shuffle(ids, createRng(99)));
    expect(presented(config, deck, 2)).toEqual(shuffle(ids, createRng(99)));
  });

  it("does not change the deck", () => {
    const before = JSON.stringify(deck);
    presented(classificationConfig({ order: { strategy: "shuffle" } }), deck, 3);
    expect(JSON.stringify(deck)).toBe(before);
  });
});

describe("balanced, algorithm B (Req 8.3)", () => {
  const cards = (spec: string, extra: (kind: string) => Record<string, unknown> = (category) => ({ category })) =>
    [...spec].map((kind, i) => card(`${kind.toLowerCase()}${i}`, extra(kind)));
  const order = (spec: string, by = "category", extra?: (kind: string) => Record<string, unknown>) =>
    balancedOrder(deckOf(cards(spec, extra)).cards, by);

  it("takes the largest group first, then alternates with ties by group order", () => {
    // A:a0 a1 a2, B:b3 b4, C:c5
    expect(order("AAABBC")).toEqual(["a0", "b3", "a1", "b4", "a2", "c5"]);
  });

  it("breaks a tie between equal groups by first appearance", () => {
    expect(order("BABA")).toEqual(["b0", "a1", "b2", "a3"]);
  });

  it("repeats a group only when it is the only one left", () => {
    expect(order("AAAAB")).toEqual(["a0", "b4", "a1", "a2", "a3"]);
  });

  it("never repeats a group while another still has cards", () => {
    for (const spec of ["AABBCC", "ABBBBCC", "AAAAABBC", "ABCABCAB", "AAABBBCCCD"]) {
      const result = order(spec);
      const kind = (id: string): string => spec[Number(id.slice(1))] as string;
      const counts = new Map<string, number>();
      for (const k of spec) counts.set(k, (counts.get(k) ?? 0) + 1);
      for (let i = 1; i < result.length; i++) {
        const prev = kind(result[i - 1] as string);
        const here = kind(result[i] as string);
        const others = result.slice(i).some((id) => kind(id) !== prev);
        if (others) expect(here).not.toBe(prev);
      }
      expect([...result].sort()).toEqual(cards(spec).map((c) => c.id).sort());
    }
  });

  it("groups missing the field together under the empty key", () => {
    const deck = deckOf([card("x1"), card("x2"), card("a3", { category: "A" })]);
    expect(balancedOrder(deck.cards, "category")).toEqual(["x1", "a3", "x2"]);
  });

  it("uses the first element of an array field", () => {
    const tagged = (kind: string): Record<string, unknown> => ({ tags: [kind, "zzz"] });
    expect(order("AABB", "tags", tagged)).toEqual(["a0", "b2", "a1", "b3"]);
  });

  it("keeps deck order inside a group and runs through the engine", () => {
    const deck = deckOf(cards("AAB"));
    const config = classificationConfig({ order: { strategy: "balanced", by: "category" } });
    expect(presented(config, deck, 1)).toEqual(["a0", "b2", "a1"]);
  });
});

describe("adaptive, algorithm A (Req 8.4)", () => {
  /** Builds the order and a state with the given queue, answers and exposure. */
  function setup(config: AppConfig, deck: Deck, patch: Partial<SessionState>) {
    const engine = engineFor(config, deck);
    const order = createOrder({ config, deck, registry: {} });
    const base = engine.createSession({ seed: 1 });
    const state: SessionState = { ...base, ...patch };
    return order.pick(state);
  }
  const adaptive = { strategy: "adaptive" } as const;
  const answer = (cardId: string, correct: boolean) => ({ cardId, actionId: "yes", correct });

  describe("classification", () => {
    const config = classificationConfig({ order: adaptive });
    const deck = deckOf([
      card("a1", { category: "A" }),
      card("a2", { category: "A" }),
      card("a3", { category: "A" }),
      card("b1", { category: "B" }),
      card("b2", { category: "B" }),
      card("n1"),
    ]);

    it("picks the category with the lowest smoothed accuracy", () => {
      // A: 1/1 correct -> 2/3; B: 0/1 -> 1/3
      const pick = setup(config, deck, {
        queue: ["a2", "b2"],
        answers: [answer("a1", true), answer("b1", false)],
      });
      expect(pick).toBe("b2");
    });

    it("breaks an accuracy tie by fewer seen answers", () => {
      // A: 1/2 -> 2/4; B unseen -> 1/2. Same accuracy, B has fewer seen.
      const pick = setup(config, deck, {
        queue: ["a3", "b1"],
        answers: [answer("a1", true), answer("a2", false)],
      });
      expect(pick).toBe("b1");
    });

    it("breaks a full tie by the category of the earliest queue card", () => {
      expect(setup(config, deck, { queue: ["b1", "a1"], answers: [] })).toBe("b1");
      expect(setup(config, deck, { queue: ["a1", "b1"], answers: [] })).toBe("a1");
    });

    it("returns the earliest queue card of the chosen category", () => {
      expect(setup(config, deck, { queue: ["a3", "b2", "b1"], answers: [answer("a1", true)] })).toBe("b2");
    });

    it("treats a card without a category as its own empty-key category", () => {
      // The empty category is unseen (1/2) and A is 1/1 correct (2/3).
      expect(setup(config, deck, { queue: ["a2", "n1"], answers: [answer("a1", true)] })).toBe("n1");
    });
  });

  describe("preference", () => {
    const config = preferenceConfig({ order: adaptive }); // traits: alpha, beta
    const deck = deckOf([
      plainCard("p1", { traits: { alpha: 0.2 } }),
      plainCard("p2", { traits: { alpha: 0.9, beta: 0.1 } }),
      plainCard("p3", { traits: { beta: 0.6 } }),
      plainCard("p4", { traits: { beta: 0.6 } }),
      plainCard("p5"),
    ]);

    it("targets the least-exposed trait and takes the heaviest card for it", () => {
      const pick = setup(config, deck, { queue: ["p1", "p2", "p3"], exposure: { alpha: 2, beta: 1 } });
      expect(pick).toBe("p3");
    });

    it("breaks an exposure tie by trait declaration order", () => {
      const pick = setup(config, deck, { queue: ["p3", "p1", "p2"], exposure: { alpha: 1, beta: 1 } });
      expect(pick).toBe("p2");
    });

    it("breaks a weight tie by queue order", () => {
      const pick = setup(config, deck, { queue: ["p4", "p3"], exposure: { alpha: 5, beta: 0 } });
      expect(pick).toBe("p4");
    });

    it("ignores a trait that no queue card carries", () => {
      const pick = setup(config, deck, { queue: ["p1", "p5"], exposure: { alpha: 9, beta: 0 } });
      expect(pick).toBe("p1");
    });

    it("falls back to queue[0] when no queue card carries a declared trait", () => {
      expect(setup(config, deck, { queue: ["p5"], exposure: { alpha: 0, beta: 0 } })).toBe("p5");
    });
  });

  it("starts from a seeded shuffle and is deterministic", () => {
    const ids = cardIds(6);
    const deck = deckOf(ids.map((id, i) => card(id, { category: i % 2 === 0 ? "A" : "B" })));
    const config = classificationConfig({ order: { strategy: "adaptive", seed: 4 } });
    const engine = engineFor(config, deck);
    const first = engine.createSession({ seed: 1 });
    const queue = shuffle(ids, createRng(4));
    expect([first.current, ...first.queue].sort()).toEqual([...ids].sort());
    expect(first.current).toBe(queue[0]);
    expect(presented(config, deck, 1)).toEqual(presented(config, deck, 2));
  });
});

describe("custom selectors (Req 8.5, 14.2, 14.3)", () => {
  const ids = cardIds(4);
  const deck = deckOf(ids.map((id) => card(id)));
  function play(selector: NonNullable<Registry["selectors"]>[string]) {
    const diagnostics: EngineError[] = [];
    const config = classificationConfig({ order: { strategy: "custom", name: "pick" } });
    const registry: Registry = { selectors: { pick: selector } };
    const order = createOrder({ config, deck, registry, onDiagnostic: (d) => diagnostics.push(d) });
    const state = engineFor(config, deck, registry).createSession({ seed: 3 });
    return { diagnostics, order, state: { ...state, queue: ["c2", "c3", "c4"], current: "c1" } };
  }

  it("starts from deck order and uses a valid selection", () => {
    const { order, diagnostics, state } = play(({ queue }) => queue[queue.length - 1]?.id ?? "");
    expect(order.baseOrder(3)).toEqual(ids);
    expect(order.pick(state)).toBe("c4");
    expect(diagnostics).toEqual([]);
  });

  it("passes the queue as cards, the seed and the step", () => {
    let seen: unknown;
    const { order, state } = play((input) => {
      seen = { queue: input.queue.map((c) => c.id), seed: input.seed, step: input.step };
      return "c3";
    });
    expect(order.pick({ ...state, answers: [{ cardId: "c1", actionId: "yes", correct: true }] })).toBe("c3");
    expect(seen).toEqual({ queue: ["c2", "c3", "c4"], seed: 3, step: 1 });
  });

  it("falls back to queue[0] with a diagnostic when the id is not in the queue", () => {
    const { order, diagnostics, state } = play(() => "c1"); // c1 is the current card, not queued
    expect(order.pick(state)).toBe("c2");
    expect(diagnostics.map((d) => d.code)).toEqual(["invalid-selection"]);
    expect(diagnostics[0]?.details).toEqual({ selector: "pick" });
  });

  it("falls back to queue[0] with a diagnostic when the selector throws", () => {
    const { order, diagnostics, state } = play(() => {
      throw new Error("boom");
    });
    expect(order.pick(state)).toBe("c2");
    expect(diagnostics.map((d) => d.code)).toEqual(["invalid-selection"]);
  });

  it("falls back when the selector returns something other than a string", () => {
    const { order, diagnostics, state } = play((() => 7) as never);
    expect(order.pick(state)).toBe("c2");
    expect(diagnostics).toHaveLength(1);
  });

  it("cannot change engine state through its inputs", () => {
    const { order, state } = play((input) => {
      (input.state.queue as string[]).length = 0;
      (input.queue as unknown[]).length = 0;
      return "c3";
    });
    expect(order.pick(state)).toBe("c3");
    expect(state.queue).toEqual(["c2", "c3", "c4"]);
  });

  it("reports through the engine's onDiagnostic and still presents every card once", () => {
    const diagnostics: EngineError[] = [];
    const config = classificationConfig({ order: { strategy: "custom", name: "pick" } });
    const created = createEngine({
      config,
      deck,
      registry: { selectors: { pick: () => "nope" } },
      onDiagnostic: (d) => diagnostics.push(d),
    });
    if (!created.ok) throw new Error(JSON.stringify(created.error));
    let state = created.value.createSession({ seed: 1 });
    const seen: string[] = [];
    while (state.phase !== "complete") {
      seen.push(state.current ?? "");
      const next = created.value.applyAction(state, "yes");
      if (next.ok && next.value.state.phase === "feedback") {
        const advanced = created.value.advance(next.value.state);
        if (!advanced.ok) throw new Error(advanced.error.message);
        state = advanced.value.state;
        continue;
      }
      if (!next.ok) throw new Error(next.error.message);
      state = next.value.state;
    }
    expect(seen).toEqual(ids);
    expect(diagnostics.length).toBeGreaterThan(0);
    expect(diagnostics.every((d) => d.code === "invalid-selection")).toBe(true);
  });
});
