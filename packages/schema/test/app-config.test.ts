import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, expectTypeOf, it } from "vitest";
import type { AppConfig, AppConfigInput } from "../src/app-config.js";
import {
  checkDeckAgainstConfig,
  collectFunctionRefs,
  defineAppConfig,
  defineDeckConfig,
  parseAppConfig,
  parseDeck,
} from "../src/api.js";
import type { Issue } from "../src/api.js";
import type { DeckConfigInput } from "../src/deck-config.js";

type Json = Record<string, unknown>;

const read = (name: string): Json =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8")) as Json;

function parsed(input: unknown): AppConfig {
  const result = parseAppConfig(input);
  if (!result.ok) throw new Error(`expected success: ${JSON.stringify(result.issues)}`);
  return result.value;
}

function failures(input: unknown): Issue[] {
  const result = parseAppConfig(input);
  if (result.ok) throw new Error("expected a failure");
  return result.issues;
}

const classification = () => read("valid/classification");
const preference = () => read("valid/preference");

describe("valid fixtures", () => {
  it("parses the classification (quiz-shaped) fixture", () => {
    const config = parsed(classification());
    expect(config.mode).toBe("classification");
    expect(config.feedback).toEqual({ timing: "pause" });
    expect(config.traits).toBeUndefined();
  });

  it("parses the preference fixture and applies defaults", () => {
    const config = parsed(preference());
    expect(config.mode).toBe("preference");
    expect(config.feedback).toEqual({ timing: "inline" });
    expect(config.traits?.prior).toBe(1);
    const profile = config.result[0];
    expect(profile).toMatchObject({ strategy: "trait-profile", blendGap: 0.1 });
    expect(config.result[1]).toEqual({ strategy: "recommend", topN: 3 });
  });

  it("defaults feedback.timing to pause in classification and keeps an explicit value", () => {
    const { feedback: _omitted, ...withoutFeedback } = classification();
    expect(parsed(withoutFeedback).feedback).toEqual({ timing: "pause" });
    expect(parsed({ ...withoutFeedback, feedback: { timing: "end" } }).feedback).toEqual({
      timing: "end",
    });
  });

  it("is idempotent: a parsed config parses to the same value", () => {
    const first = parsed(preference());
    expect(parsed(first)).toEqual(first);
  });

  it("fills category-breakdown and balanced `by` with category", () => {
    const config = parsed({
      ...classification(),
      order: { strategy: "balanced" },
      result: [{ strategy: "category-breakdown" }],
    });
    expect(config.order).toEqual({ strategy: "balanced", by: "category" });
    expect(config.result).toEqual([{ strategy: "category-breakdown", by: "category" }]);
  });
});

describe("cross-field checks (one fixture per code)", () => {
  const cases: [string, string, (string | number)[]][] = [
    ["duplicate-action-id", "duplicate-action-id", ["actions", 1, "id"]],
    ["duplicate-direction", "duplicate-direction", ["actions", 1, "direction"]],
    ["duplicate-key", "duplicate-key", ["actions", 1, "key"]],
    ["reserved-key", "reserved-key", ["actions", 1, "key"]],
    ["effects-action-mismatch-missing", "effects-action-mismatch", ["effects"]],
    ["effects-action-mismatch-extra", "effects-action-mismatch", ["effects", "skip"]],
    ["traits-sum-out-of-range", "traits-sum-out-of-range", ["effects", "like"]],
    ["unknown-action", "unknown-action", ["expected", "rules", 0, "action"]],
    ["missing-expected-map", "missing-expected-map", ["expected", "from"]],
    ["unknown-trait", "unknown-trait", ["deck", "map", "traits", "gamma"]],
    ["unknown-trait-catalog", "unknown-trait", ["deck", "catalog", "map", "traits", "gamma"]],
    ["balance-by-expected", "balance-by-expected", ["deck", "select", "balanceBy"]],
    ["duplicate-trait", "duplicate-trait", ["traits", "items", 1, "id"]],
    ["duplicate-strategy", "duplicate-strategy", ["result", 1, "strategy"]],
    ["strategy-mode-mismatch", "strategy-mode-mismatch", ["result", 0, "strategy"]],
    ["missing-tally", "missing-tally", ["result", 0, "by"]],
    ["archetype-coverage", "archetype-coverage", ["result", 0, "archetypes"]],
    ["bad-blend-key", "bad-blend-key", ["result", 0, "blends", "beta+alpha"]],
    ["missing-catalog-map", "missing-catalog-map", ["result", 0, "strategy"]],
    ["duplicate-variant", "duplicate-variant", ["theme", "variants", 1, "id"]],
    // Deck-config codes reported through the real AppConfigSchema (Req 7.10, 7.11).
    ["deck-records-at-format", "records-at-format", ["deck", "input", "recordsAt"]],
    [
      "deck-catalog-balance-by-expected",
      "catalog-balance-by-expected",
      ["deck", "catalog", "select", "balanceBy"],
    ],
  ];

  it("has a fixture file for every case and no stray fixtures", () => {
    const files = readdirSync(new URL("./fixtures/invalid/", import.meta.url))
      .map((f) => f.replace(/\.json$/, ""))
      .sort();
    expect(files).toEqual(cases.map(([name]) => name).sort());
  });

  it.each(cases)("%s reports exactly %s", (name, code, path) => {
    const issues = failures(read(`invalid/${name}`));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code, path });
  });

  it("reports the second action when ids, directions and keys all repeat", () => {
    const base = classification();
    const dup = { id: "yes", label: "Again", direction: "right", key: "ArrowRight" };
    const expected = { rules: [{ when: { field: "meta.level", eq: "a" }, action: "yes" }], otherwise: "skip-card" };
    const issues = failures({ ...base, expected, actions: [(base.actions as Json[])[0], dup] });
    expect(issues.map((i) => [i.code, i.path])).toEqual([
      ["duplicate-action-id", ["actions", 1, "id"]],
      ["duplicate-direction", ["actions", 1, "direction"]],
      ["duplicate-key", ["actions", 1, "key"]],
    ]);
  });

  it("accepts a negative traits coefficient and a list summing to exactly the bound", () => {
    const withEffects = (like: unknown) =>
      parseAppConfig({ ...preference(), effects: { like, pass: [{ traits: -1 }] } }).ok;
    expect(withEffects([{ traits: -0.5 }])).toBe(true);
    expect(withEffects([{ traits: 0.5 }, { traits: 0.5 }])).toBe(true);
    expect(withEffects([{ traits: 0.1 }, { traits: 0.2 }, { traits: 0.7 }])).toBe(true); // float noise
    expect(withEffects([{ traits: -0.6 }, { traits: -0.6 }])).toBe(false);
  });

  it("reports a traits coefficient outside [-1, 1] as a plain schema issue", () => {
    const issues = failures({ ...preference(), effects: { like: [{ traits: 1.5 }], pass: [] } });
    expect(issues.every((i) => i.path[0] === "effects" && i.path[1] === "like")).toBe(true);
  });

  it("accepts expected from the card when the map provides it", () => {
    const base = classification();
    const deck = base.deck as Json;
    const map = deck.map as Json;
    const config = {
      ...base,
      expected: { from: "card" },
      deck: { ...deck, map: { ...map, expected: "answer" } },
    };
    expect(parseAppConfig(config).ok).toBe(true);
  });

  it("accepts balanceBy expected in classification", () => {
    const deck = classification().deck as Json;
    expect((deck.select as Json).balanceBy).toBe("expected");
    expect(parseAppConfig(classification()).ok).toBe(true);
  });

  it("treats every map trait as unknown when a classification config declares no traits", () => {
    const base = classification();
    const deck = base.deck as Json;
    const map = deck.map as Json;
    const issues = failures({
      ...base,
      deck: { ...deck, map: { ...map, traits: { alpha: { const: 1 } } } },
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: "unknown-trait", path: ["deck", "map", "traits", "alpha"] });
  });

  it("rejects an unknown mode at the discriminator", () => {
    const issues = failures({ ...classification(), mode: "quiz" });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toEqual(["mode"]);
  });

  it("allows a custom result and a custom order to repeat names", () => {
    const config = parsed({
      ...classification(),
      order: { strategy: "custom", name: "pickOrder" },
      result: [
        { strategy: "custom", name: "one" },
        { strategy: "custom", name: "one" },
      ],
    });
    expect(config.result).toHaveLength(2);
  });
});

describe("nested deck config issues use the real AppConfigSchema", () => {
  it("reports deck-config shape issues under [\"deck\", ...]", () => {
    const base = classification();
    const deck = base.deck as Json;
    const issues = failures({ ...base, deck: { ...deck, select: { size: 0, seed: 1 } } });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: "too-small", path: ["deck", "select", "size"] });
  });

  it("reports issues inside a nested union under [\"deck\", ...]", () => {
    const base = classification();
    const deck = base.deck as Json;
    const map = deck.map as Json;
    const issues = failures({ ...base, deck: { ...deck, map: { ...map, image: { src: "a" } } } });
    expect(issues.every((i) => i.path[0] === "deck" && i.path[1] === "map")).toBe(true);
  });
});

describe("traits.prior", () => {
  const withPrior = (prior: unknown) =>
    parseAppConfig({ ...preference(), traits: { prior, items: [{ id: "alpha", label: "A" }, { id: "beta", label: "B" }, { id: "gamma", label: "C" }] } });

  it("defaults to 1 when omitted and keeps 0 and 2.5 unchanged", () => {
    expect(parsed(preference()).traits?.prior).toBe(1);
    for (const prior of [0, 2.5]) {
      const result = withPrior(prior);
      if (!result.ok) throw new Error("expected success");
      expect(result.value.traits?.prior).toBe(prior);
    }
  });

  it.each([-0.1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, "1"])(
    "rejects %s with one issue at [traits, prior]",
    (prior) => {
      const result = withPrior(prior);
      if (result.ok) throw new Error("expected a failure");
      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]?.path).toEqual(["traits", "prior"]);
    },
  );

  it("parses a classification config without traits", () => {
    expect(parsed(classification()).traits).toBeUndefined();
  });

  it("applies the prior default inside an optional classification traits block", () => {
    const config = parsed({ ...classification(), traits: { items: [{ id: "alpha", label: "A" }] } });
    expect(config.traits).toEqual({ prior: 1, items: [{ id: "alpha", label: "A" }] });
  });

  it("requires at least one trait in preference and allows none in classification", () => {
    expect(parseAppConfig({ ...preference(), traits: { items: [] } }).ok).toBe(false);
    expect(parseAppConfig({ ...classification(), traits: { items: [] } }).ok).toBe(true);
  });
});

describe("checkDeckAgainstConfig", () => {
  const deckOf = (name: string) => {
    const result = parseDeck(read(`valid/${name}`));
    if (!result.ok) throw new Error("fixture deck must parse");
    return result.value;
  };

  it("returns [] for the matching fixture decks", () => {
    expect(checkDeckAgainstConfig(deckOf("classification-deck"), parsed(classification()))).toEqual([]);
    expect(checkDeckAgainstConfig(deckOf("preference-deck"), parsed(preference()))).toEqual([]);
  });

  it("flags an undeclared card action at that action", () => {
    const deck = deckOf("classification-deck");
    const card = deck.cards[1];
    if (card === undefined) throw new Error("fixture");
    const issues = checkDeckAgainstConfig(
      { ...deck, cards: [deck.cards[0]!, { ...card, actions: ["yes", "maybe"], expected: "yes" }] },
      parsed(classification()),
    );
    expect(issues.map((i) => [i.code, i.path])).toEqual([["unknown-action", ["cards", 1, "actions", 1]]]);
  });

  it("flags a missing expected and an unplayable expected in classification", () => {
    const deck = deckOf("classification-deck");
    const [first, second] = deck.cards;
    if (first === undefined || second === undefined) throw new Error("fixture");
    const { expected: _drop, ...noExpected } = first;
    const issues = checkDeckAgainstConfig(
      { ...deck, cards: [noExpected, { ...second, actions: ["yes"], expected: "no" }] },
      parsed(classification()),
    );
    expect(issues.map((i) => [i.code, i.path])).toEqual([
      ["missing-expected", ["cards", 0]],
      ["unplayable-expected", ["cards", 1, "expected"]],
    ]);
  });

  it("does not require expected in preference", () => {
    expect(checkDeckAgainstConfig(deckOf("preference-deck"), parsed(preference()))).toEqual([]);
  });

  it("flags an undeclared trait on a card and on a catalog item", () => {
    const deck = deckOf("preference-deck");
    const [card] = deck.cards;
    const [item] = deck.catalog ?? [];
    if (card === undefined || item === undefined) throw new Error("fixture");
    const issues = checkDeckAgainstConfig(
      {
        ...deck,
        cards: [{ ...card, traits: { delta: 0.5 } }],
        catalog: [{ ...item, traits: { epsilon: 1 } }],
      },
      parsed(preference()),
    );
    expect(issues.map((i) => [i.code, i.path])).toEqual([
      ["unknown-trait", ["cards", 0, "traits", "delta"]],
      ["unknown-trait", ["catalog", 0, "traits", "epsilon"]],
    ]);
  });

  it("flags a missing or empty catalog when recommend is configured", () => {
    const deck = deckOf("preference-deck");
    for (const catalog of [undefined, []]) {
      const { catalog: _drop, ...rest } = deck;
      const issues = checkDeckAgainstConfig(
        catalog === undefined ? rest : { ...rest, catalog },
        parsed(preference()),
      );
      expect(issues.map((i) => i.code)).toEqual(["missing-catalog"]);
    }
  });

  it("flags a deck id that differs from the config's deck id", () => {
    const issues = checkDeckAgainstConfig(
      { ...deckOf("classification-deck"), id: "other-deck" },
      parsed(classification()),
    );
    expect(issues.map((i) => [i.code, i.path])).toEqual([["deck-id-mismatch", ["id"]]]);
  });
});

describe("collectFunctionRefs", () => {
  it("returns empty lists when nothing is custom", () => {
    expect(collectFunctionRefs(parsed(classification()))).toEqual({
      effects: [],
      selectors: [],
      results: [],
    });
  });

  it("collects custom names, sorted and de-duplicated", () => {
    const config = parsed({
      ...classification(),
      order: { strategy: "custom", name: "pickOrder" },
      effects: {
        onCorrect: [{ custom: "zeta" }, { custom: "alpha", args: { n: 1 } }],
        onWrong: [{ custom: "zeta" }, { score: -1 }],
      },
      result: [{ strategy: "custom", name: "summary" }, { strategy: "custom", name: "chart" }, { strategy: "score-summary" }],
    });
    expect(collectFunctionRefs(config)).toEqual({
      effects: ["alpha", "zeta"],
      selectors: ["pickOrder"],
      results: ["chart", "summary"],
    });
  });

  it("reads preference effects per action", () => {
    const config = parsed({
      ...preference(),
      effects: { like: [{ custom: "beta" }], pass: [{ custom: "alpha" }, { custom: "beta" }] },
    });
    expect(collectFunctionRefs(config).effects).toEqual(["alpha", "beta"]);
  });
});

describe("define helpers", () => {
  it("return their argument unchanged and keep defaults optional", () => {
    const deck = defineDeckConfig({
      id: "alpha-deck",
      input: { path: "i.json", format: "json" },
      map: { id: "code", title: "name", source: { dataset: "alpha", idField: "code" } },
      select: { size: 5, seed: 1 },
    });
    expect(deck.select.size).toBe(5);
    const config = defineAppConfig({
      ...(preference() as unknown as AppConfigInput),
    });
    expect(config.mode).toBe("preference");
    expectTypeOf(defineDeckConfig<DeckConfigInput>).returns.toEqualTypeOf<DeckConfigInput>();
  });

  it("type-checks an authored literal without prior or feedback", () => {
    const authored = defineAppConfig({
      schemaVersion: "0.1.0",
      app: { id: "alpha-app", name: "Alpha", instruction: "Pick." },
      mode: "preference",
      deck: {
        id: "alpha-deck",
        input: { path: "i.json", format: "json" },
        map: { id: "code", title: "name", source: { dataset: "alpha", idField: "code" } },
        select: { size: 5, seed: 1 },
      },
      traits: { items: [{ id: "alpha", label: "Alpha" }] },
      actions: [
        { id: "like", label: "Like", direction: "right", key: "ArrowRight" },
        { id: "pass", label: "Pass", direction: "left", key: "ArrowLeft" },
      ],
      order: { strategy: "sequential" },
      effects: { like: [{ traits: 0.5 }], pass: [] },
      result: [{ strategy: "trait-profile", archetypes: { alpha: "A" }, fallback: "Mixed" }],
      theme: { id: "alpha-theme" },
    });
    expect(parseAppConfig(authored).ok).toBe(true);
  });
});

describe("parseAppConfig totality", () => {
  it("never throws on odd input", () => {
    const cyclic: Json = {};
    cyclic.self = cyclic;
    for (const input of [null, undefined, 1, "x", [], () => 1, cyclic, { mode: "classification" }]) {
      const result = parseAppConfig(input);
      expect(result.ok).toBe(false);
    }
  });
});
