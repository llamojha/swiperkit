import { describe, expect, it, vi } from "vitest";
import type { SessionState } from "@swiperkit/schema";
import { SessionStateSchema, OutcomeSchema } from "@swiperkit/schema";
import { createEngine, defineRegistry } from "./index.js";
import type { Engine, SessionEvent, Transition } from "./index.js";
import { card, classificationConfig, deckOf, engineFor, preferenceConfig } from "../test/fixtures.js";

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** Unwraps a successful transition. */
function must(t: Transition): { state: SessionState; outcome: SessionState["lastOutcome"] } {
  if (!t.ok) throw new Error(`${t.error.code}: ${t.error.message}`);
  return t.value;
}

/** Dispatches `actionId` and, when the app pauses on feedback, advances. */
function play(engine: Engine, state: SessionState, actionId: string): SessionState {
  const next = must(engine.applyAction(state, actionId)).state;
  return next.phase === "feedback" ? must(engine.advance(next)).state : next;
}

const THREE = () => [
  card("c1", { expected: "yes", category: "red", explanation: "Because." }),
  card("c2", { expected: "no", category: "blue" }),
  card("c3", { expected: "yes", category: "red" }),
];

function classification(timing: "pause" | "inline" | "end" | "none" = "inline", cards = THREE()) {
  const config = classificationConfig({ feedback: { timing } });
  return engineFor(config, deckOf(cards, config));
}

describe("createEngine (Req 1)", () => {
  it("returns an engine for a matching config and deck, with an 8-hex fingerprint", () => {
    const engine = classification();
    expect(engine.fingerprint).toMatch(/^[0-9a-f]{8}$/);
    expect(engine.deck.cards).toHaveLength(3);
  });

  it("returns one deck-config-mismatch error per issue", () => {
    const config = classificationConfig();
    const deck = deckOf([card("c1"), card("c2", { expected: "yes" }), card("c3")], config);
    const result = createEngine({ config, deck });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.map((e) => e.code)).toEqual(["deck-config-mismatch", "deck-config-mismatch"]);
    expect(result.error.map((e) => e.path)).toEqual([["cards", 0], ["cards", 2]]);
  });

  it("returns unknown-function naming the kind and the name", () => {
    const config = classificationConfig({
      order: { strategy: "custom", name: "pickIt" },
      effects: { onCorrect: [{ custom: "boost" }], onWrong: [] },
      result: [{ strategy: "custom", name: "summarise" }],
    });
    const deck = deckOf(THREE(), config);
    const result = createEngine({ config, deck });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.map((e) => e.code)).toEqual(["unknown-function", "unknown-function", "unknown-function"]);
    expect(result.error.map((e) => e.details)).toEqual([
      { kind: "effect", name: "boost" },
      { kind: "selector", name: "pickIt" },
      { kind: "result", name: "summarise" },
    ]);
    expect(result.error[0]?.message).toContain('"boost"');
  });

  it("does not treat inherited object keys as registered functions", () => {
    const config = classificationConfig({ effects: { onCorrect: [{ custom: "constructor" }], onWrong: [] } });
    const result = createEngine({ config, deck: deckOf(THREE(), config), registry: { effects: {} } });
    expect(result.ok).toBe(false);
  });

  it("accepts a registry that defines every referenced function", () => {
    const config = classificationConfig({ effects: { onCorrect: [{ custom: "boost" }], onWrong: [] } });
    const registry = defineRegistry({ effects: { boost: () => 1 } });
    expect(createEngine({ config, deck: deckOf(THREE(), config), registry }).ok).toBe(true);
  });

  it("does not mutate config, deck or registry (Req 1.4)", () => {
    const config = deepFreeze(
      classificationConfig({ effects: { onCorrect: [{ custom: "boost" }, { tally: "category" }], onWrong: [{ review: true }] } }),
    );
    const deck = deepFreeze(deckOf(THREE(), config));
    const registry = deepFreeze({ effects: { boost: () => 1 } });
    const created = createEngine({ config, deck, registry });
    if (!created.ok) throw new Error("engine");
    let state = created.value.createSession({ seed: 7 });
    state = play(created.value, state, "yes");
    state = play(created.value, state, "yes");
    expect(state.answers).toHaveLength(2);
  });
});

describe("session lifecycle (Req 2, 9)", () => {
  it("starts answering on the first deck card, the rest queued in order", () => {
    const engine = classification();
    const state = engine.createSession({ seed: 5 });
    expect(state.phase).toBe("answering");
    expect(state.current).toBe("c1");
    expect(state.queue).toEqual(["c2", "c3"]);
    expect(state.answers).toEqual([]);
    expect(state.lastOutcome).toBeNull();
    expect(SessionStateSchema.safeParse(state).success).toBe(true);
    expect(engine.currentCard(state)?.id).toBe("c1");
    expect(engine.availableActions(state).map((a) => a.id)).toEqual(["yes", "no"]);
  });

  it("keeps the seed as an unsigned 32-bit integer", () => {
    const engine = classification();
    expect(engine.createSession({ seed: -1 }).seed).toBe(0xffffffff);
    expect(engine.createSession({ seed: 2 ** 32 + 3 }).seed).toBe(3);
  });

  it("starts complete on an empty deck", () => {
    const engine = classification("inline", []);
    const state = engine.createSession({ seed: 1 });
    expect(state.phase).toBe("complete");
    expect(state.current).toBeNull();
    expect(engine.currentCard(state)).toBeNull();
    expect(engine.availableActions(state)).toEqual([]);
    expect(engine.progress(state)).toEqual({ answered: 0, total: 0, position: 0, fraction: 1 });
  });

  it("completes after the last answer when no pause is pending", () => {
    const engine = classification("inline");
    let state = engine.createSession({ seed: 1 });
    for (const id of ["yes", "no", "yes"]) state = play(engine, state, id);
    expect(state.phase).toBe("complete");
    expect(state.current).toBeNull();
    expect(state.queue).toEqual([]);
    expect(engine.progress(state)).toEqual({ answered: 3, total: 3, position: 3, fraction: 1 });
  });

  it("reports progress while answering", () => {
    const engine = classification("inline");
    let state = engine.createSession({ seed: 1 });
    expect(engine.progress(state)).toEqual({ answered: 0, total: 3, position: 1, fraction: 0 });
    state = play(engine, state, "yes");
    expect(engine.progress(state)).toEqual({ answered: 1, total: 3, position: 2, fraction: 1 / 3 });
  });

  it("restart returns the same value as createSession", () => {
    const engine = classification();
    let state = engine.createSession({ seed: 1 });
    state = play(engine, state, "yes");
    const restarted = must(engine.dispatch(state, { type: "restart", seed: 9 }));
    expect(restarted.outcome).toBeNull();
    expect(restarted.state).toEqual(engine.createSession({ seed: 9 }));
  });

  it("an action restricted by card.actions limits availableActions", () => {
    const config = classificationConfig();
    const engine = engineFor(config, deckOf([card("c1", { expected: "yes", actions: ["yes"] })], config));
    expect(engine.availableActions(engine.createSession({ seed: 1 })).map((a) => a.id)).toEqual(["yes"]);
  });
});

describe("applying an action (Req 3, 4)", () => {
  it("classification: correct uses onCorrect and reports expected", () => {
    const engine = classification();
    const { state, outcome } = must(engine.applyAction(engine.createSession({ seed: 1 }), "yes"));
    expect(outcome).toEqual({
      cardId: "c1",
      actionId: "yes",
      step: 1,
      correct: true,
      expected: "yes",
      pointsDelta: 2,
      points: 2,
      streak: 1,
      traitDeltas: [],
      review: false,
      explanation: "Because.",
    });
    expect(OutcomeSchema.safeParse(outcome).success).toBe(true);
    expect(state.lastOutcome).toEqual(outcome);
    expect(state.answers).toEqual([{ cardId: "c1", actionId: "yes", correct: true }]);
    expect(state.current).toBe("c2");
  });

  it("classification: wrong uses onWrong", () => {
    const engine = classification();
    const { outcome, state } = must(engine.applyAction(engine.createSession({ seed: 1 }), "no"));
    expect(outcome).toMatchObject({ correct: false, expected: "yes", pointsDelta: 0, streak: 0, review: true, explanation: "Because." });
    expect(state.review).toEqual(["c1"]);
  });

  it("preference: correct is null, expected is null, effects[actionId] applies", () => {
    const config = preferenceConfig();
    const engine = engineFor(config, deckOf([card("c1", { traits: { alpha: 1 } })], config));
    const { outcome } = must(engine.applyAction(engine.createSession({ seed: 1 }), "yes"));
    expect(outcome).toMatchObject({ correct: null, expected: null, pointsDelta: 1, explanation: null });
  });

  it("pause: waits in feedback on the answered card until advance", () => {
    const engine = classification("pause");
    const answered = must(engine.applyAction(engine.createSession({ seed: 1 }), "yes")).state;
    expect(answered.phase).toBe("feedback");
    expect(answered.current).toBe("c1");
    expect(answered.queue).toEqual(["c2", "c3"]);
    expect(engine.currentCard(answered)?.id).toBe("c1");
    expect(engine.availableActions(answered)).toEqual([]);
    const advanced = must(engine.advance(answered));
    expect(advanced.outcome).toBeNull();
    expect(advanced.state.phase).toBe("answering");
    expect(advanced.state.current).toBe("c2");
    expect(advanced.state.lastOutcome).toEqual(answered.lastOutcome);
  });

  it("pause: advancing after the last answer completes the session", () => {
    const engine = classification("pause", [card("c1", { expected: "yes" })]);
    const answered = must(engine.applyAction(engine.createSession({ seed: 1 }), "yes")).state;
    expect(answered.phase).toBe("feedback");
    const done = must(engine.advance(answered)).state;
    expect(done.phase).toBe("complete");
    expect(done.current).toBeNull();
  });

  it.each(["inline", "end", "none"] as const)("%s: selects the next card in the same transition", (timing) => {
    const engine = classification(timing);
    const state = must(engine.applyAction(engine.createSession({ seed: 1 }), "yes")).state;
    expect(state.phase).toBe("answering");
    expect(state.current).toBe("c2");
  });

  it.each(["pause", "inline", "end", "none"] as const)("%s: the outcome always carries the explanation", (timing) => {
    const engine = classification(timing);
    const { outcome } = must(engine.applyAction(engine.createSession({ seed: 1 }), "yes"));
    expect(outcome?.explanation).toBe("Because.");
  });

  it("applyAction and advance are shorthands for dispatch", () => {
    const engine = classification("pause");
    const s0 = engine.createSession({ seed: 1 });
    expect(engine.applyAction(s0, "no")).toEqual(engine.dispatch(s0, { type: "action", actionId: "no" }));
    const s1 = must(engine.applyAction(s0, "no")).state;
    expect(engine.advance(s1)).toEqual(engine.dispatch(s1, { type: "advance" }));
  });
});

describe("dispatch errors leave the state untouched (Req 3.5, 3.6, 15)", () => {
  /** Dispatches on a deep-frozen state, so any mutation throws, and checks the error code. */
  function expectError(engine: Engine, state: SessionState, event: unknown, code: string) {
    const before = structuredClone(state);
    deepFreeze(state);
    const result = engine.dispatch(state, event as SessionEvent);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
    expect(state).toEqual(before);
  }

  it("unknown-action", () => {
    const engine = classification();
    const s = engine.createSession({ seed: 1 });
    expectError(engine, s, { type: "action", actionId: "maybe" }, "unknown-action");
    expectError(engine, s, { type: "action", actionId: "" }, "unknown-action");
    expectError(engine, s, { type: "action", actionId: "__proto__" }, "unknown-action");
    expectError(engine, s, { type: "action", actionId: "constructor" }, "unknown-action");
  });

  it("action-not-allowed", () => {
    const config = classificationConfig();
    const engine = engineFor(config, deckOf([card("c1", { expected: "yes", actions: ["yes"] })], config));
    expectError(engine, engine.createSession({ seed: 1 }), { type: "action", actionId: "no" }, "action-not-allowed");
  });

  it("wrong-phase: an action during feedback, and advance outside feedback", () => {
    const engine = classification("pause");
    const answering = engine.createSession({ seed: 1 });
    const feedback = must(engine.applyAction(answering, "yes")).state;
    expectError(engine, feedback, { type: "action", actionId: "yes" }, "wrong-phase");
    expectError(engine, answering, { type: "advance" }, "wrong-phase");
  });

  it("session-complete, and advance on a complete session is wrong-phase", () => {
    const engine = classification("inline", [card("c1", { expected: "yes" })]);
    const done = play(engine, engine.createSession({ seed: 1 }), "yes");
    expect(done.phase).toBe("complete");
    expectError(engine, done, { type: "action", actionId: "yes" }, "session-complete");
    expectError(engine, done, { type: "advance" }, "wrong-phase");
  });

  it("invalid-event", () => {
    const engine = classification();
    const s = engine.createSession({ seed: 1 });
    expectError(engine, s, { type: "bogus" }, "invalid-event");
    expectError(engine, s, {}, "invalid-event");
    expectError(engine, s, null, "invalid-event");
    expectError(engine, s, { type: "action" }, "invalid-event");
    expectError(engine, s, { type: "action", actionId: 3 }, "invalid-event");
    expectError(engine, s, { type: "restart" }, "invalid-event");
    expectError(engine, s, { type: "restart", seed: Number.NaN }, "invalid-event");
    expectError(engine, s, { type: "restart", seed: "1" }, "invalid-event");
  });

  it("stale-session when the state belongs to another app or deck", () => {
    const engine = classification();
    const s = engine.createSession({ seed: 1 });
    expectError(engine, { ...s, appId: "other-app" }, { type: "advance" }, "stale-session");
    expectError(engine, { ...s, deckId: "other-deck" }, { type: "action", actionId: "yes" }, "stale-session");
    expectError(engine, { ...s, current: "not-in-deck" }, { type: "action", actionId: "yes" }, "stale-session");
  });

  it("custom-function-failed when a custom effect throws, after earlier effects ran", () => {
    const boom = vi.fn(() => {
      throw new Error("nope");
    });
    const config = classificationConfig({
      effects: { onCorrect: [{ score: 5 }, { streak: "increment" }, { custom: "boom" }], onWrong: [] },
    });
    const engine = engineFor(config, deckOf(THREE(), config), { effects: { boom } });
    expectError(engine, engine.createSession({ seed: 1 }), { type: "action", actionId: "yes" }, "custom-function-failed");
    expect(boom).toHaveBeenCalledTimes(1);
  });

  it("custom-function-failed when a custom effect returns a non-JSON value", () => {
    const config = classificationConfig({ effects: { onCorrect: [{ custom: "bad" }], onWrong: [] } });
    for (const value of [undefined, Number.NaN, () => 1, { a: undefined }, 10n]) {
      const engine = engineFor(config, deckOf(THREE(), config), {
        effects: { bad: (() => value) as never },
      });
      expectError(engine, engine.createSession({ seed: 1 }), { type: "action", actionId: "yes" }, "custom-function-failed");
    }
  });
});

describe("effect primitives (Req 5)", () => {
  const run = (engine: Engine, ids: string[], seed = 1) =>
    ids.reduce((state, id) => play(engine, state, id), engine.createSession({ seed }));

  it("score adds to points and bestStreak tracks the highest streak", () => {
    const engine = classification("inline");
    // yes (correct) +2 streak 1, no (correct on c2) +2 streak 2, no (wrong on c3) resets
    const state = run(engine, ["yes", "no", "no"]);
    expect(state.points).toBe(4);
    expect(state.streak).toBe(0);
    expect(state.bestStreak).toBe(2);
  });

  it("streak increment and reset", () => {
    const config = classificationConfig({
      effects: { onCorrect: [{ streak: "increment" }, { streak: "increment" }], onWrong: [{ streak: "reset" }] },
    });
    const engine = engineFor(config, deckOf(THREE(), config));
    const afterCorrect = play(engine, engine.createSession({ seed: 1 }), "yes");
    expect(afterCorrect.streak).toBe(2);
    expect(afterCorrect.bestStreak).toBe(2);
    const afterWrong = play(engine, afterCorrect, "yes"); // c2 expects "no"
    expect(afterWrong.streak).toBe(0);
    expect(afterWrong.bestStreak).toBe(2);
  });

  it("tally counts the card value under correct / wrong", () => {
    const engine = classification("inline");
    const state = run(engine, ["yes", "yes", "no"]); // c1 correct red, c2 wrong blue, c3 wrong red
    expect(state.tallies).toEqual({ category: { red: { correct: 1, wrong: 1 }, blue: { wrong: 1 } } });
  });

  it("tally counts each array element, skips non-scalar and missing values", () => {
    const config = classificationConfig({
      effects: {
        onCorrect: [{ tally: "tags" }, { tally: "meta.n" }, { tally: "meta.flag" }, { tally: "meta.none" }, { tally: "category" }],
        onWrong: [],
      },
    });
    const cards = [card("c1", { expected: "yes", tags: ["a", "b", "a"], meta: { n: 3, flag: true } })];
    const engine = engineFor(config, deckOf(cards, config));
    const state = play(engine, engine.createSession({ seed: 1 }), "yes");
    expect(state.tallies).toEqual({
      tags: { a: { correct: 2 }, b: { correct: 1 } },
      "meta.n": { "3": { correct: 1 } },
    });
  });

  it("tally handles data values that name object internals", () => {
    const config = classificationConfig({ effects: { onCorrect: [{ tally: "category" }], onWrong: [] } });
    const cards = [
      card("c1", { expected: "yes", category: "__proto__" }),
      card("c2", { expected: "yes", category: "constructor" }),
      card("c3", { expected: "yes", category: "__proto__" }),
    ];
    const engine = engineFor(config, deckOf(cards, config));
    const state = run(engine, ["yes", "yes", "yes"]);
    const byValue = state.tallies["category"] as Record<string, Record<string, number>>;
    expect(Object.keys(byValue).sort()).toEqual(["__proto__", "constructor"]);
    expect(Object.getOwnPropertyDescriptor(byValue, "__proto__")?.value).toEqual({ correct: 2 });
    expect(byValue["constructor"]).toEqual({ correct: 1 });
    expect(Object.getPrototypeOf(byValue)).toBe(Object.prototype);
    expect(SessionStateSchema.safeParse(state).success).toBe(true);
  });

  it("tally keys the preference counts by action id", () => {
    const config = preferenceConfig({ effects: { yes: [{ tally: "category" }], no: [{ tally: "category" }] } });
    const engine = engineFor(config, deckOf([card("c1", { category: "red" }), card("c2", { category: "red" })], config));
    const state = run(engine, ["yes", "no"]);
    expect(state.tallies).toEqual({ category: { red: { yes: 1, no: 1 } } });
  });

  it("review and flag record each card once, in first-hit order", () => {
    const config = classificationConfig({
      effects: { onCorrect: [], onWrong: [{ review: true }, { review: true }, { flag: "missed" }, { flag: "missed" }, { flag: "constructor" }] },
    });
    const engine = engineFor(config, deckOf(THREE(), config));
    const state = run(engine, ["no", "yes", "no"]); // c1 wrong, c2 wrong, c3 wrong
    expect(state.review).toEqual(["c1", "c2", "c3"]);
    expect(state.flags["missed"]).toEqual(["c1", "c2", "c3"]);
    expect(state.flags["constructor"]).toEqual(["c1", "c2", "c3"]);
  });

  describe("traits and exposure", () => {
    const config = () =>
      preferenceConfig({
        effects: { yes: [{ traits: 0.5 }, { traits: 0.25 }], no: [{ traits: -1 }, { traits: 1 }, { traits: -0.5 }] },
      });

    it("adds coefficient x weight to each declared trait the card carries, and reports the deltas", () => {
      const cfg = config();
      const engine = engineFor(cfg, deckOf([card("c1", { traits: { beta: 0.5, alpha: 0.5 } })], cfg));
      const { state, outcome } = must(engine.applyAction(engine.createSession({ seed: 1 }), "yes"));
      expect(state.profile).toEqual({ alpha: 0.375, beta: 0.375 });
      expect(Object.keys(state.profile)).toEqual(["alpha", "beta"]);
      expect(outcome?.traitDeltas).toEqual([
        { trait: "alpha", delta: 0.375 },
        { trait: "beta", delta: 0.375 },
      ]);
    });

    it("adds the weight to exposure for every carried trait", () => {
      const cfg = config();
      const engine = engineFor(cfg, deckOf([card("c1", { traits: { alpha: 0.5 } }), card("c2", { traits: { alpha: 1, beta: 0.25 } })], cfg));
      const state = play(engine, play(engine, engine.createSession({ seed: 1 }), "yes"), "no");
      expect(state.exposure).toEqual({ alpha: 1.5, beta: 0.25 });
      expect(state.profile).toEqual({ alpha: 0.5 * 0.75 + 1 * -0.5, beta: -0.5 * 0.25 });
    });

    it("updates exposure whatever the action, even with no traits effect", () => {
      const cfg = preferenceConfig({ effects: { yes: [{ traits: 1 }], no: [{ score: 1 }] } });
      const engine = engineFor(cfg, deckOf([card("c1", { traits: { alpha: 0.75 } })], cfg));
      const state = play(engine, engine.createSession({ seed: 1 }), "no");
      expect(state.exposure).toEqual({ alpha: 0.75, beta: 0 });
      expect(state.profile).toEqual({ alpha: 0, beta: 0 });
    });

    it("leaves traits a card does not carry untouched and omits unchanged traits from deltas", () => {
      const cfg = config();
      const engine = engineFor(cfg, deckOf([card("c1", { traits: { beta: 1 } }), card("c2", { traits: { alpha: 0 } })], cfg));
      const first = must(engine.applyAction(engine.createSession({ seed: 1 }), "yes"));
      expect(first.state.profile).toEqual({ alpha: 0, beta: 0.75 });
      expect(first.outcome?.traitDeltas).toEqual([{ trait: "beta", delta: 0.75 }]);
      const second = must(engine.applyAction(first.state, "yes"));
      expect(second.outcome?.traitDeltas).toEqual([]);
    });

    it("normalises negative zero", () => {
      const cfg = preferenceConfig({ effects: { yes: [{ traits: 1 }], no: [{ traits: -0.5 }, { score: -0 }] } });
      const engine = engineFor(cfg, deckOf([card("c1", { traits: { alpha: 0 } })], cfg));
      const { state, outcome } = must(engine.applyAction(engine.createSession({ seed: 1 }), "no"));
      expect(Object.is(state.profile["alpha"], 0)).toBe(true);
      expect(Object.is(state.exposure["alpha"], 0)).toBe(true);
      expect(Object.is(state.points, 0)).toBe(true);
      expect(Object.is(outcome?.pointsDelta, 0)).toBe(true);
      expect(outcome?.traitDeltas).toEqual([]);
    });
  });

  describe("custom effects (Req 5.4, 14.3)", () => {
    it("passes prev, card, action, correctness, args and the earlier state; stores the JSON result", () => {
      const calls: unknown[] = [];
      const config = classificationConfig({
        effects: { onCorrect: [{ custom: "counter", args: { by: 2 } }], onWrong: [] },
      });
      const engine = engineFor(config, deckOf(THREE(), config), {
        effects: {
          counter: ({ prev, card: c, actionId, correct, args, state }) => {
            calls.push({ prev, card: c.id, actionId, correct, args, answers: state.answers.length });
            return ((typeof prev === "number" ? prev : 0) + 2) as number;
          },
        },
      });
      const state = play(engine, play(engine, engine.createSession({ seed: 1 }), "yes"), "no");
      expect(calls).toEqual([
        { prev: undefined, card: "c1", actionId: "yes", correct: true, args: { by: 2 }, answers: 0 },
        { prev: 2, card: "c2", actionId: "no", correct: true, args: { by: 2 }, answers: 1 },
      ]);
      expect(state.custom).toEqual({ counter: 4 });
    });

    it("cannot change engine state through its inputs or its returned object", () => {
      const kept = { list: [1] };
      const config = classificationConfig({ effects: { onCorrect: [{ custom: "sneaky" }], onWrong: [] } });
      const engine = engineFor(config, deckOf(THREE(), config), {
        effects: {
          sneaky: ({ card: c, state }) => {
            (c as { title: string }).title = "changed";
            state.points = 999;
            state.answers.push({ cardId: "x", actionId: "yes", correct: true });
            return kept;
          },
        },
      });
      const state = must(engine.applyAction(engine.createSession({ seed: 1 }), "yes")).state;
      kept.list.push(2);
      expect(engine.deck.cards[0]?.title).toBe("Card c1");
      expect(state.points).toBe(0);
      expect(state.answers).toHaveLength(1);
      expect(state.custom).toEqual({ sneaky: { list: [1] } });
    });
  });
});
