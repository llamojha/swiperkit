import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION, parseAppConfig, parseDeck } from "@swiperkit/schema";
import type { AppConfig, Deck, SessionState } from "@swiperkit/schema";
import { defineRegistry } from "./index.js";
import type { Engine, Registry, ResultSection } from "./index.js";
import { card, classificationConfig, deckOf, engineFor, preferenceConfig } from "../test/fixtures.js";

function must(t: ReturnType<Engine["applyAction"]>): SessionState {
  if (!t.ok) throw new Error(`${t.error.code}: ${t.error.message}`);
  return t.value.state;
}

/** Applies each action in turn, advancing past feedback pauses. */
function playAll(engine: Engine, actions: string[], seed = 1): SessionState[] {
  let state = engine.createSession({ seed });
  const states: SessionState[] = [];
  for (const id of actions) {
    state = must(engine.applyAction(state, id));
    if (state.phase === "feedback") state = must(engine.advance(state));
    states.push(state);
  }
  return states;
}

function section<K extends ResultSection["kind"]>(
  engine: Engine,
  state: SessionState,
  kind: K,
): Extract<ResultSection, { kind: K }> {
  const found = engine.getResult(state)?.sections.find((s) => s.kind === kind);
  if (found === undefined) throw new Error(`no ${kind} section`);
  return found as Extract<ResultSection, { kind: K }>;
}

describe("worked example 1: classification (design, domain-free)", () => {
  const config = classificationConfig({
    feedback: { timing: "pause" },
    effects: {
      onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "category" }],
      onWrong: [{ streak: "reset" }, { review: true }],
    },
    result: [{ strategy: "score-summary" }, { strategy: "category-breakdown" }],
  });
  const deck = deckOf(
    [
      card("alpha", { category: "one", expected: "yes" }),
      card("beta", { category: "two", expected: "no" }),
      card("gamma", { category: "three", expected: "no" }),
    ],
    config,
  );
  const engine = engineFor(config, deck);

  it("tracks points, streak, bestStreak and review after each answer", () => {
    const states = playAll(engine, ["yes", "no", "yes"]);
    expect(states.map((s) => [s.points, s.streak, s.bestStreak, s.review])).toEqual([
      [1, 1, 1, []],
      [2, 2, 2, []],
      [2, 0, 2, ["gamma"]],
    ]);
  });

  it("reports the score summary and category breakdown of the design table", () => {
    const final = playAll(engine, ["yes", "no", "yes"]).at(-1) as SessionState;
    const result = engine.getResult(final);
    expect(result?.answered).toBe(3);
    expect(result?.total).toBe(3);
    expect(result?.sections).toHaveLength(2);

    const summary = section(engine, final, "score-summary");
    expect(summary).toMatchObject({ points: 2, correct: 2, wrong: 1, answered: 3, total: 3, bestStreak: 2 });
    expect(summary.accuracy).toBeCloseTo(2 / 3, 12);

    expect(section(engine, final, "category-breakdown")).toEqual({
      kind: "category-breakdown",
      by: "category",
      categories: [
        { key: "one", correct: 1, review: 0 },
        { key: "two", correct: 1, review: 0 },
        { key: "three", correct: 0, review: 1 },
      ],
      strong: ["one", "two"],
      toReview: ["three"],
      reviewCards: ["gamma"],
    });
  });

  it("returns null in every phase before completion", () => {
    let state = engine.createSession({ seed: 1 });
    expect(engine.getResult(state)).toBeNull();
    state = must(engine.applyAction(state, "yes"));
    expect(state.phase).toBe("feedback");
    expect(engine.getResult(state)).toBeNull();
  });

  it("returns null for a session of another app or deck", () => {
    const final = playAll(engine, ["yes", "no", "yes"]).at(-1) as SessionState;
    expect(engine.getResult({ ...final, deckId: "other-deck" })).toBeNull();
  });
});

describe("worked example 2: preference with recommend (design, domain-free)", () => {
  const TRAITS = ["alpha", "beta", "gamma", "delta"] as const;

  function build(prior: number): { engine: Engine; config: AppConfig; deck: Deck } {
    const config = parseAppConfig({
      schemaVersion: SCHEMA_VERSION,
      app: { id: "sample-app", name: "Sample", instruction: "Choose." },
      mode: "preference",
      deck: {
        id: "sample-deck",
        input: { path: "data/raw/items.json", format: "json" },
        map: { id: "code", title: "name", traits: { alpha: { const: 1 } }, source: { dataset: "sample", idField: "code" } },
        select: { size: 10, seed: 1 },
        catalog: {
          input: { path: "data/raw/catalog.json", format: "json" },
          map: { id: "code", title: "name", traits: { alpha: { const: 1 } }, source: { dataset: "sample", idField: "code" } },
        },
      },
      actions: [
        { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
        { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
      ],
      order: { strategy: "sequential" },
      traits: { prior, items: TRAITS.map((id) => ({ id, label: id.toUpperCase() })) },
      feedback: { timing: "inline" },
      effects: { yes: [{ traits: 1 }], no: [{ traits: -0.5 }] },
      result: [
        {
          strategy: "trait-profile",
          fallback: "Neutral",
          blendGap: 0.1,
          archetypes: { alpha: "First", beta: "Second", gamma: "Third", delta: "Fourth" },
          blends: { "alpha+delta": "First-Fourth" },
        },
        { strategy: "recommend", topN: 3 },
      ],
      theme: { id: "sample-theme" },
    });
    if (!config.ok) throw new Error(JSON.stringify(config.issues));

    const src = (id: string) => ({ dataset: "sample", id });
    const parsed = parseDeck({
      schemaVersion: SCHEMA_VERSION,
      id: "sample-deck",
      cards: [
        { id: "c1", title: "C1", source: src("c1"), traits: { alpha: 0.9, delta: 0.8 } },
        { id: "c2", title: "C2", source: src("c2"), traits: { gamma: 0.9, beta: 0.4 } },
        { id: "c3", title: "C3", source: src("c3"), traits: { beta: 0.9 } },
        { id: "c4", title: "C4", source: src("c4"), traits: { alpha: 0.6, delta: 0.9 } },
        { id: "c5", title: "C5", source: src("c5"), traits: { delta: 0.5, gamma: 0.3 } },
      ],
      // Listed out of rank order on purpose.
      catalog: [
        { id: "item-c", title: "Item C", source: src("item-c"), traits: { alpha: 0.1, beta: 0.9, gamma: 0.6, delta: 0.1 } },
        { id: "item-a", title: "Item A", source: src("item-a"), traits: { alpha: 0.8, beta: 0.1, gamma: 0.2, delta: 0.9 } },
        { id: "item-b", title: "Item B", source: src("item-b"), traits: { alpha: 0.2, beta: 0.5, gamma: 0.9, delta: 0.2 } },
      ],
    });
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    return { engine: engineFor(config.value, parsed.value), config: config.value, deck: parsed.value };
  }

  const SESSION = ["yes", "yes", "no", "yes", "no"];

  it("moves the raw profile as in the design table", () => {
    const states = playAll(build(1).engine, SESSION);
    const profiles = states.map((s) => TRAITS.map((t) => s.profile[t]));
    const expected = [
      [0.9, 0, 0, 0.8],
      [0.9, 0.4, 0.9, 0.8],
      [0.9, -0.05, 0.9, 0.8],
      [1.5, -0.05, 0.9, 1.7],
      [1.5, -0.05, 0.75, 1.45],
    ];
    profiles.forEach((row, i) => row.forEach((v, j) => expect(v).toBeCloseTo(expected[i]?.[j] as number, 12)));
  });

  it("reproduces the prior 1 and prior 0 columns of the score table", () => {
    const table = [
      { trait: "alpha", profile: 1.5, exposure: 1.5, score: 0.8, percent: 80, percent0: 100 },
      { trait: "beta", profile: -0.05, exposure: 1.3, score: 0.5 - 0.025 / 2.3, percent: 49, percent0: 48 },
      { trait: "gamma", profile: 0.75, exposure: 1.2, score: 0.5 + 0.375 / 2.2, percent: 67, percent0: 81 },
      { trait: "delta", profile: 1.45, exposure: 2.2, score: 0.7265625, percent: 73, percent0: 83 },
    ];
    const withPrior = build(1).engine;
    const final = playAll(withPrior, SESSION).at(-1) as SessionState;
    const scores = withPrior.traitScores(final);
    expect(scores).toHaveLength(4);
    table.forEach((row, i) => {
      const s = scores[i];
      expect(s?.trait).toBe(row.trait);
      expect(s?.seen).toBe(true);
      expect(s?.raw).toBeCloseTo(row.profile, 12);
      expect(s?.exposure).toBeCloseTo(row.exposure, 12);
      expect(s?.score).toBeCloseTo(row.score, 12);
      expect(s?.percent).toBe(row.percent);
    });

    const noPrior = build(0).engine;
    const scores0 = noPrior.traitScores(playAll(noPrior, SESSION).at(-1) as SessionState);
    expect(scores0.map((s) => s.percent)).toEqual(table.map((r) => r.percent0));
    expect(scores0[0]?.score).toBe(1);
  });

  it("selects the blend archetype with prior 1 and the single archetype with prior 0", () => {
    const one = build(1).engine;
    const profile1 = section(one, playAll(one, SESSION).at(-1) as SessionState, "trait-profile");
    expect(profile1.archetype).toEqual({ kind: "blend", traits: ["alpha", "delta"], name: "First-Fourth" });
    expect(profile1.traits.map((t) => t.trait)).toEqual(["alpha", "beta", "gamma", "delta"]);

    const zero = build(0).engine;
    const profile0 = section(zero, playAll(zero, SESSION).at(-1) as SessionState, "trait-profile");
    expect(profile0.archetype).toEqual({ kind: "single", traits: ["alpha"], name: "First" });
  });

  it("ranks the catalog 74 / 64 / 59 with match 0.738 / 0.641 / 0.585", () => {
    const { engine } = build(1);
    const { items } = section(engine, playAll(engine, SESSION).at(-1) as SessionState, "recommend");
    expect(items.map((i) => [i.id, i.title, i.percent])).toEqual([
      ["item-a", "Item A", 74],
      ["item-b", "Item B", 64],
      ["item-c", "Item C", 59],
    ]);
    expect(items[0]?.match).toBeCloseTo(0.738, 3);
    expect(items[1]?.match).toBeCloseTo(0.641, 3);
    expect(items[2]?.match).toBeCloseTo(0.585, 3);
    // Exact inputs from the design: Σ w·score / Σ w.
    const [a, c, f, n] = [0.8, 0.5 - 0.025 / 2.3, 0.5 + 0.375 / 2.2, 0.7265625];
    expect(items[0]?.match).toBeCloseTo((0.8 * a + 0.1 * c + 0.2 * f + 0.9 * n) / 2.0, 12);
  });
});

describe("recommend edge cases (Req 11.5)", () => {
  function engineWith(catalogTraits: Record<string, number>[], topN: number) {
    const config = preferenceConfig({
      deck: {
        id: "sample-deck",
        input: { path: "data/raw/items.json", format: "json" },
        map: { id: "code", title: "name", traits: { alpha: { const: 1 } }, source: { dataset: "sample", idField: "code" } },
        select: { size: 10, seed: 1 },
        catalog: {
          input: { path: "data/raw/catalog.json", format: "json" },
          map: { id: "code", title: "name", traits: { alpha: { const: 1 } }, source: { dataset: "sample", idField: "code" } },
        },
      },
      result: [{ strategy: "recommend", topN }],
    });
    const parsed = parseDeck({
      schemaVersion: SCHEMA_VERSION,
      id: "sample-deck",
      cards: [{ id: "c1", title: "C1", source: { dataset: "sample", id: "c1" }, traits: { alpha: 1 } }],
      catalog: catalogTraits.map((traits, i) => ({
        id: `item-${i}`,
        title: `Item ${i}`,
        source: { dataset: "sample", id: `item-${i}` },
        traits,
      })),
    });
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    return engineFor(config, parsed.value);
  }

  it("scores an all-zero-weight item 0 and ranks equal matches by id", () => {
    const engine = engineWith([{ beta: 0 }, { alpha: 1 }, { alpha: 1 }, { beta: 1 }], 10);
    const final = playAll(engine, ["yes"]).at(-1) as SessionState;
    const { items } = section(engine, final, "recommend");
    // alpha is 0.75; beta is unseen, so 0.5; the zero-weight item has match 0.
    expect(items.map((i) => [i.id, i.match])).toEqual([
      ["item-1", 0.75],
      ["item-2", 0.75],
      ["item-3", 0.5],
      ["item-0", 0],
    ]);
  });

  it("returns at most topN items", () => {
    const engine = engineWith([{ alpha: 1 }, { alpha: 0.5 }, { beta: 1 }], 2);
    const final = playAll(engine, ["yes"]).at(-1) as SessionState;
    expect(section(engine, final, "recommend").items.map((i) => i.id)).toEqual(["item-0", "item-1"]);
  });
});

describe("custom results never throw (Req 11.6)", () => {
  const registry = defineRegistry({
    results: {
      ok: ({ state, deck, args }) => ({ answered: state.answers.length, cards: deck.cards.length, args: args ?? null }),
      boom: () => {
        throw new Error("kaput");
      },
      notJson: () => ({ at: new Map() }) as never,
      undef: () => undefined as never,
      nan: () => Number.NaN,
      mutate: ({ state }) => {
        (state as { points: number }).points = 999;
        return state.points;
      },
    },
  } satisfies Registry);

  function run(name: string, args?: unknown) {
    const config = classificationConfig({
      feedback: { timing: "inline" },
      result: [{ strategy: "score-summary" }, { strategy: "custom", name, ...(args === undefined ? {} : { args }) }],
    });
    const engine = engineFor(config, deckOf([card("c1", { expected: "yes" })], config), registry);
    const final = playAll(engine, ["yes"]).at(-1) as SessionState;
    return { engine, final, result: engine.getResult(final) };
  }

  it("returns the validated data, and passes args through", () => {
    const { result } = run("ok", { k: [1, "a"] });
    expect(result?.sections[1]).toEqual({
      kind: "custom",
      name: "ok",
      data: { answered: 1, cards: 1, args: { k: [1, "a"] } },
    });
  });

  it.each(["boom", "notJson", "undef", "nan"])("%s yields data null and an error section", (name) => {
    const { result } = run(name);
    expect(result?.sections[0]?.kind).toBe("score-summary");
    expect(result?.sections[1]).toMatchObject({
      kind: "custom",
      name,
      data: null,
      error: { code: "custom-function-failed", details: { result: name } },
    });
  });

  it("gives the function copies, so it cannot change the session state", () => {
    const { final, result } = run("mutate");
    expect(final.points).toBe(2);
    expect(result?.sections[1]).toMatchObject({ data: 999 });
  });
});

describe("category breakdown details (Req 11.3)", () => {
  it("keeps only categories with a tally or a review card, in deck first-appearance order, and handles empty decks", () => {
    const config = classificationConfig({
      feedback: { timing: "inline" },
      effects: { onCorrect: [{ tally: "category" }], onWrong: [{ review: true }] },
      result: [{ strategy: "category-breakdown", by: "category" }],
    });
    const deck = deckOf(
      [
        card("c1", { category: "one", expected: "yes" }),
        card("c2", { category: "two", expected: "yes" }),
        card("c3", { category: "one", expected: "yes" }),
        card("c4", { expected: "yes" }),
      ],
      config,
    );
    const engine = engineFor(config, deck);
    // c1 wrong (review), c2 right (tally), c3 right (tally), c4 right but has no category.
    const final = playAll(engine, ["no", "yes", "yes", "yes"]).at(-1) as SessionState;
    expect(section(engine, final, "category-breakdown")).toMatchObject({
      categories: [
        { key: "one", correct: 1, review: 1 },
        { key: "two", correct: 1, review: 0 },
      ],
      strong: ["two"],
      toReview: ["one"],
      reviewCards: ["c1"],
    });

    const empty = engineFor(config, deckOf([], config));
    const done = empty.createSession({ seed: 1 });
    expect(empty.getResult(done)).toEqual({
      answered: 0,
      total: 0,
      sections: [{ kind: "category-breakdown", by: "category", categories: [], strong: [], toReview: [], reviewCards: [] }],
    });
  });

  it("scores an empty deck with accuracy 0", () => {
    const config = classificationConfig();
    const engine = engineFor(config, deckOf([], config));
    expect(engine.getResult(engine.createSession({ seed: 1 }))?.sections[0]).toMatchObject({
      kind: "score-summary",
      answered: 0,
      total: 0,
      accuracy: 0,
    });
  });
});
