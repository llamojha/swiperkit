import { describe, expect, it } from "vitest";
import type { SessionState } from "@swiperkit/schema";
import { selectArchetype } from "./index.js";
import type { Engine, TraitScore } from "./index.js";
import { card, classificationConfig, deckOf, engineFor, preferenceConfig } from "../test/fixtures.js";

/** Plays `yes` for every card (a full love when the card weight is 1) and returns the final state. */
function playAll(engine: Engine, actionId: string): SessionState {
  let state = engine.createSession({ seed: 1 });
  while (state.phase !== "complete") {
    const t = engine.applyAction(state, actionId);
    if (!t.ok) throw new Error(t.error.message);
    state = t.value.state;
  }
  return state;
}

function setup(prior: number | undefined, cards: ReturnType<typeof card>[]) {
  const config = preferenceConfig({
    traits: {
      ...(prior === undefined ? {} : { prior }),
      items: [
        { id: "alpha", label: "Alpha" },
        { id: "beta", label: "Beta" },
      ],
    },
  });
  return engineFor(config, deckOf(cards, config));
}

const loved = (n: number) => Array.from({ length: n }, (_, i) => card(`c${i}`, { traits: { alpha: 1 } }));

describe("traitScores and the prior (Req 10.4, 10.5, 10.6)", () => {
  it("one loved weight-1 card with prior 1 reads 0.75 / 75", () => {
    const engine = setup(1, loved(1));
    const alpha = engine.traitScores(playAll(engine, "yes"))[0];
    expect(alpha).toMatchObject({ trait: "alpha", label: "Alpha", raw: 1, exposure: 1, seen: true, score: 0.75, percent: 75 });
  });

  it("the schema default prior is 1", () => {
    const engine = setup(undefined, loved(1));
    expect(engine.traitScores(playAll(engine, "yes"))[0]?.score).toBe(0.75);
  });

  it("five loved weight-1 cards in a row read 11/12 / 92", () => {
    const engine = setup(1, loved(5));
    const alpha = engine.traitScores(playAll(engine, "yes"))[0];
    expect(alpha?.score).toBeCloseTo(11 / 12, 12);
    expect(alpha?.percent).toBe(92);
  });

  it.each([1, 0])("a declared trait never carried is unseen, 0.5 / 50 and finite (prior %s)", (prior) => {
    const engine = setup(prior, loved(2));
    const beta = engine.traitScores(playAll(engine, "yes"))[1];
    expect(beta).toEqual({ trait: "beta", label: "Beta", raw: 0, exposure: 0, seen: false, score: 0.5, percent: 50 });
  });

  it("prior 0 after one loved weight-1 card reads exactly 1.0", () => {
    const engine = setup(0, loved(1));
    const alpha = engine.traitScores(playAll(engine, "yes"))[0];
    expect(alpha).toMatchObject({ seen: true, score: 1, percent: 100 });
  });

  it("prior 0 with a net-negative profile reads below neutral and stays in range", () => {
    const engine = setup(0, loved(2));
    const alpha = engine.traitScores(playAll(engine, "no"))[0];
    expect(alpha?.score).toBe(0.25); // 0.5 + 0.5 × (-1) / 2
    expect(alpha?.percent).toBe(25);
  });

  it("answers an unseen session at any phase: every trait 0.5 before the first answer", () => {
    const engine = setup(1, loved(2));
    const scores = engine.traitScores(engine.createSession({ seed: 3 }));
    expect(scores.map((s) => [s.trait, s.seen, s.score])).toEqual([
      ["alpha", false, 0.5],
      ["beta", false, 0.5],
    ]);
  });

  it("returns no scores for a config without traits", () => {
    const config = classificationConfig();
    const engine = engineFor(config, deckOf([card("c1", { expected: "yes" })], config));
    expect(engine.traitScores(engine.createSession({ seed: 1 }))).toEqual([]);
  });
});

const score = (trait: string, value: number): TraitScore => ({
  trait,
  label: trait,
  raw: 0,
  exposure: 1,
  seen: true,
  score: value,
  percent: Math.round(100 * value),
});

const strategy = (extra: { blends?: Record<string, string>; blendGap?: number } = {}) => ({
  strategy: "trait-profile" as const,
  archetypes: { alpha: "A", beta: "B", gamma: "C" },
  blendGap: extra.blendGap ?? 0.1,
  fallback: "Open",
  ...(extra.blends === undefined ? {} : { blends: extra.blends }),
});

describe("selectArchetype (Req 11.4)", () => {
  it("falls back when the top score is at or below neutral", () => {
    expect(selectArchetype([score("alpha", 0.5), score("beta", 0.4)], strategy())).toEqual({
      kind: "fallback",
      traits: [],
      name: "Open",
    });
  });

  it("falls back for an empty trait list", () => {
    expect(selectArchetype([], strategy()).kind).toBe("fallback");
  });

  it("picks a single archetype when the gap is at least blendGap (strict comparison)", () => {
    const scores = [score("alpha", 0.75), score("beta", 0.5)];
    expect(selectArchetype(scores, strategy({ blends: { "alpha+beta": "AB" }, blendGap: 0.25 }))).toEqual({
      kind: "single",
      traits: ["alpha"],
      name: "A",
    });
  });

  it("blends the top two when the gap is under blendGap and the blend exists, in declaration order", () => {
    const scores = [score("alpha", 0.75), score("beta", 0.8), score("gamma", 0.2)];
    expect(selectArchetype(scores, strategy({ blends: { "alpha+beta": "AB" } }))).toEqual({
      kind: "blend",
      traits: ["alpha", "beta"],
      name: "AB",
    });
  });

  it("uses the single top archetype when the blend name is missing (C5)", () => {
    const scores = [score("alpha", 0.7), score("beta", 0.8)];
    expect(selectArchetype(scores, strategy({ blends: { "beta+alpha": "BA" } }))).toEqual({
      kind: "single",
      traits: ["beta"],
      name: "B",
    });
  });

  it("breaks score ties by declaration order", () => {
    const scores = [score("alpha", 0.9), score("beta", 0.9), score("gamma", 0.1)];
    expect(selectArchetype(scores, strategy({ blendGap: 0 }))).toMatchObject({ kind: "single", traits: ["alpha"] });
  });
});
