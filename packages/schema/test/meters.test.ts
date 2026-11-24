import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkDeckAgainstConfig, parseAppConfig, parseDeck, parseSessionSnapshot, stringifyDeck } from "../src/api.js";
import type { AppConfig } from "../src/app-config.js";
import { arbMetersConfig, arbMetersDeck } from "../src/testing.js";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- test helper over untyped fixtures

const metersConfig = (): Json => ({
  schemaVersion: "0.1.0",
  app: { id: "alpha-app", name: "Alpha", instruction: "Keep every bar above zero." },
  mode: "meters",
  deck: {
    id: "alpha-deck",
    input: { path: "data/raw/items.csv", format: "csv" },
    map: {
      id: "code",
      title: "name",
      explanation: "note",
      meters: {
        yes: { alpha: "yes_alpha", beta: { const: 0 } },
        no: { alpha: "no_alpha", beta: "no_beta" },
      },
      source: { dataset: "alpha", idField: "code" },
    },
    select: { size: 10, seed: 1 },
  },
  actions: [
    { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
    { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
  ],
  meters: {
    items: [
      { id: "alpha", label: "Alpha" },
      { id: "beta", label: "Beta", min: 0, max: 10, start: 5 },
    ],
    endWhen: { at: { alpha: "min", beta: "both" } },
  },
  order: { strategy: "shuffle" },
  result: [{ strategy: "meter-summary" }],
  theme: { id: "alpha-theme" },
});

const parsed = (input: unknown): AppConfig => {
  const r = parseAppConfig(input);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.value;
};
const failures = (input: unknown) => {
  const r = parseAppConfig(input);
  if (r.ok) throw new Error("expected a failure");
  return r.issues;
};
/** The meters config as another mode: drops the meters-only keys, then applies the overrides. */
const asMode = (overrides: Json): Json => {
  const { meters: _m, ...rest } = metersConfig();
  return { ...rest, ...overrides };
};
/** Applies `edit` to a fresh config and returns the single issue it must cause. */
function issueOf(edit: (c: Json) => void) {
  const c = metersConfig();
  edit(c);
  const issues = failures(c);
  expect(issues).toHaveLength(1);
  return issues[0];
}

describe("meters config: defaults and shape (Req 1)", () => {
  it("parses and applies the meter, effects and feedback defaults", () => {
    const config = parsed(metersConfig());
    if (config.mode !== "meters") throw new Error("mode");
    expect(config.meters.items[0]).toEqual({ id: "alpha", label: "Alpha", min: 0, max: 100, start: 50 });
    expect(config.effects).toEqual({});
    expect(config.feedback).toEqual({ timing: "inline" });
  });

  it("uses floor((min + max) / 2) as the start, also for a negative range", () => {
    const c = metersConfig();
    c.meters.items = [{ id: "alpha", label: "A", min: -5, max: 0 }];
    delete c.meters.endWhen;
    for (const row of Object.values<Json>(c.deck.map.meters)) delete row.beta;
    const config = parsed(c);
    if (config.mode !== "meters") throw new Error("mode");
    expect(config.meters.items[0]?.start).toBe(-3);
  });

  it("is idempotent", () => {
    const first = parsed(metersConfig());
    expect(parsed(first)).toEqual(first);
  });

  it("keeps an explicit feedback timing", () => {
    expect(parsed({ ...metersConfig(), feedback: { timing: "pause" } }).feedback).toEqual({ timing: "pause" });
  });

  it("accepts 1 and 24 bars and rejects 0 and 25", () => {
    const withBars = (n: number) => {
      const c = metersConfig();
      const ids = Array.from({ length: n }, (_, i) => `bar${i + 1}`);
      c.meters = { items: ids.map((id) => ({ id, label: id })) };
      c.deck.map.meters = Object.fromEntries(
        ["yes", "no"].map((a) => [a, Object.fromEntries(ids.map((id) => [id, { const: 1 }]))]),
      );
      return c;
    };
    expect(parseAppConfig(withBars(1)).ok).toBe(true);
    expect(parseAppConfig(withBars(24)).ok).toBe(true);
    expect(parseAppConfig(withBars(25)).ok).toBe(false);
    expect(parseAppConfig(withBars(0)).ok).toBe(false);
  });

  it("rejects traits and expected in meters mode", () => {
    expect(parseAppConfig({ ...metersConfig(), traits: { items: [{ id: "alpha", label: "A" }] } }).ok).toBe(false);
    expect(parseAppConfig({ ...metersConfig(), expected: { from: "card" } }).ok).toBe(false);
  });

  it("rejects fractional, out-of-bounds and misnamed meter fields", () => {
    const bad = (item: Json) => {
      const c = metersConfig();
      c.meters.items[0] = { id: "alpha", label: "A", ...item };
      delete c.meters.endWhen;
      return parseAppConfig(c).ok;
    };
    expect(bad({ start: 1.5 })).toBe(false);
    expect(bad({ max: 1001 })).toBe(false);
    expect(bad({ min: -1001 })).toBe(false);
    expect(bad({ icon: "Not Valid" })).toBe(false);
    expect(bad({ icon: "gauge" })).toBe(true);
    expect(bad({ label: "" })).toBe(false);
  });

  it("rejects an empty endWhen", () => {
    expect(issueOf((c) => (c.meters.endWhen = { at: {} }))).toBeDefined();
  });

});

describe("meters config: one failing case per code (N5)", () => {
  const cases: [string, string, (string | number)[], (c: Json) => void][] = [
    ["duplicate-meter", "duplicate-meter", ["meters", "items", 1, "id"], 
      (c) => {
        c.meters.items[1] = { id: "alpha", label: "Again" };
        delete c.meters.endWhen.at.beta;
        for (const row of Object.values<Json>(c.deck.map.meters)) delete row.beta;
      },
    ],
    ["bad-meter-range", "bad-meter-range", ["meters", "items", 1, "max"], (c) => (c.meters.items[1].max = 0)],
    ["start-out-of-range", "start-out-of-range", ["meters", "items", 1, "start"], (c) => (c.meters.items[1].start = 11)],
    ["end-unknown-meter", "end-unknown-meter", ["meters", "endWhen", "at", "zeta"], (c) => (c.meters.endWhen.at.zeta = "min")],
    [
      "end-start-on-limit",
      "end-start-on-limit",
      ["meters", "endWhen", "at", "alpha"],
      (c) => (c.meters.items[0].start = 0),
    ],
    [
      "meters-traits-effect",
      "meters-traits-effect",
      ["effects", "yes", 0],
      (c) => (c.effects = { yes: [{ traits: 0.5 }] }),
    ],
    ["meters-order-adaptive", "meters-order-adaptive", ["order", "strategy"], (c) => (c.order = { strategy: "adaptive" })],
    ["effects-action-mismatch", "effects-action-mismatch", ["effects", "skip"], (c) => (c.effects = { skip: [] })],
    [
      "strategy-mode-mismatch (existing strategy)",
      "strategy-mode-mismatch",
      ["result", 0, "strategy"],
      (c) => (c.result = [{ strategy: "score-summary" }]),
    ],
    ["missing-meters-map", "missing-meters-map", ["deck", "map"], (c) => delete c.deck.map.meters],
    [
      "meters-map-incomplete (action)",
      "meters-map-incomplete",
      ["deck", "map", "meters", "no"],
      (c) => delete c.deck.map.meters.no,
    ],
    [
      "meters-map-incomplete (meter)",
      "meters-map-incomplete",
      ["deck", "map", "meters", "no", "beta"],
      (c) => delete c.deck.map.meters.no.beta,
    ],
    ["unknown-action (map)", "unknown-action", ["deck", "map", "meters", "skip"], (c) => (c.deck.map.meters.skip = {})],
    ["unknown-meter (map)", "unknown-meter", ["deck", "map", "meters", "yes", "zeta"], (c) => (c.deck.map.meters.yes.zeta = "z")],
  ];

  it.each(cases)("%s", (_name, code, path, edit) => {
    const issue = issueOf(edit);
    expect(issue).toMatchObject({ code, path });
  });

  it("strategy-mode-mismatch for a meters strategy outside meters mode", () => {
    const preference = JSON.parse(
      JSON.stringify({
        ...asMode({}),
        mode: "preference",
        traits: { items: [{ id: "alpha", label: "A" }] },
        effects: { yes: [], no: [] },
        result: [{ strategy: "meter-summary" }],
        deck: { ...metersConfig().deck, map: { id: "code", title: "name", source: { dataset: "alpha", idField: "code" } } },
      }),
    ) as Json;
    expect(failures(preference)).toEqual([expect.objectContaining({ code: "strategy-mode-mismatch", path: ["result", 0, "strategy"] })]);
  });

  it("meters-map-wrong-mode for a meters map in another mode", () => {
    const c = metersConfig();
    const classification: Json = {
      ...asMode({}),
      mode: "classification",
      expected: { from: "card" },
      effects: { onCorrect: [], onWrong: [] },
      result: [{ strategy: "score-summary" }],
    };
    classification.deck = { ...c.deck, map: { ...c.deck.map, expected: "answer" } };
    const codes = failures(classification).map((i) => [i.code, i.path]);
    expect(codes).toEqual([["meters-map-wrong-mode", ["deck", "map", "meters"]]]);
  });

  it("passes the same cases when written correctly", () => {
    expect(parseAppConfig(metersConfig()).ok).toBe(true);
    const c = metersConfig();
    c.meters.items[0].start = 1; // off the limit
    expect(parseAppConfig(c).ok).toBe(true);
  });
});

// ---- deck against config ---------------------------------------------------------------------

const card = (id: string, extra: Json = {}): Json => ({
  id,
  title: `Card ${id}`,
  source: { dataset: "alpha", id },
  meters: { yes: { alpha: 10, beta: -5 }, no: { alpha: -10, beta: 0 } },
  ...extra,
});
const deckOf = (cards: Json[]) => {
  const r = parseDeck({ schemaVersion: "0.1.0", id: "alpha-deck", cards });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.value;
};
const codes = (cards: Json[], config = parsed(metersConfig())) =>
  checkDeckAgainstConfig(deckOf(cards), config).map((i) => [i.code, i.path]);

describe("deck against a meters config (Req 2)", () => {
  it("passes a complete deck, zero amounts and an entry for an action the card does not offer", () => {
    expect(codes([card("a"), card("b", { actions: ["yes"], meters: { yes: { alpha: 0, beta: 0 } } })])).toEqual([]);
    expect(codes([card("c", { actions: ["yes"] })])).toEqual([]);
  });

  it("missing-meters", () => {
    const { meters: _m, ...bare } = card("a");
    expect(codes([bare])).toEqual([["missing-meters", ["cards", 0]]]);
  });

  it("meters-incomplete for a missing action and a missing meter", () => {
    expect(codes([card("a", { meters: { yes: { alpha: 1, beta: 1 } } })])).toEqual([["meters-incomplete", ["cards", 0, "meters", "no"]]]);
    expect(codes([card("a", { meters: { yes: { alpha: 1, beta: 1 }, no: { alpha: 1 } } })])).toEqual([
      ["meters-incomplete", ["cards", 0, "meters", "no", "beta"]],
    ]);
  });

  it("does not need amounts for an action the card does not offer", () => {
    expect(codes([card("a", { actions: ["yes"], meters: { yes: { alpha: 1, beta: 1 } } })])).toEqual([]);
  });

  it("unknown-action and unknown-meter", () => {
    expect(codes([card("a", { meters: { ...card("a").meters, skip: { alpha: 1, beta: 1 } } })])).toEqual([
      ["unknown-action", ["cards", 0, "meters", "skip"]],
    ]);
    expect(codes([card("a", { meters: { yes: { alpha: 1, beta: 1, zeta: 1 }, no: { alpha: 1, beta: 1 } } })])).toEqual([
      ["unknown-meter", ["cards", 0, "meters", "yes", "zeta"]],
    ]);
  });

  it("meter-amount-out-of-range: the limit passes, one past it fails", () => {
    const at = (beta: number) => card("a", { meters: { yes: { alpha: 100, beta }, no: { alpha: -100, beta: -10 } } });
    expect(codes([at(10)])).toEqual([]);
    expect(codes([at(11)])).toEqual([["meter-amount-out-of-range", ["cards", 0, "meters", "yes", "beta"]]]);
  });

  it("rejects an amount that is not a whole number at parse time", () => {
    expect(parseDeck({ schemaVersion: "0.1.0", id: "alpha-deck", cards: [card("a", { meters: { yes: { alpha: 1.5, beta: 0 } } })] }).ok).toBe(false);
  });

  it("meters-not-allowed in another mode", () => {
    const config = parsed({
      ...asMode({}),
      mode: "classification",
      expected: { from: "card" },
      effects: { onCorrect: [], onWrong: [] },
      result: [{ strategy: "score-summary" }],
      deck: { ...metersConfig().deck, map: { id: "code", title: "name", expected: "answer", source: { dataset: "alpha", idField: "code" } } },
    });
    expect(codes([card("a", { expected: "yes" })], config)).toEqual([["meters-not-allowed", ["cards", 0, "meters"]]]);
  });
});

describe("cards without meters keep their bytes (Req 2.2, 7.8)", () => {
  it("adds no meters field by default", () => {
    const deck = deckOf([{ id: "a", title: "A", source: { dataset: "alpha", id: "a" } }]);
    expect(Object.keys(deck.cards[0] ?? {}).sort()).toEqual(["id", "meta", "source", "tags", "title", "traits"]);
    expect(stringifyDeck(deck)).not.toContain("meters");
  });
});

describe("session state fields (Req 7.2)", () => {
  const state = (extra: Json) => ({
    kind: "swiperkit-session",
    schemaVersion: "0.1.0",
    fingerprint: "00000000",
    state: {
      format: 1, appId: "alpha-app", deckId: "alpha-deck", seed: 1, phase: "answering", queue: [], current: null, answers: [],
      points: 0, streak: 0, bestStreak: 0, tallies: {}, review: [], flags: {}, profile: {}, exposure: {}, custom: {},
      lastOutcome: null, ...extra,
    },
  });
  it("accepts the optional meters and ended fields and rejects a malformed one", () => {
    expect(parseSessionSnapshot(state({})).ok).toBe(true);
    expect(parseSessionSnapshot(state({ meters: { alpha: 50 }, ended: { meter: "alpha", side: "min" } })).ok).toBe(true);
    expect(parseSessionSnapshot(state({ meters: { alpha: 1.5 } })).ok).toBe(false);
    expect(parseSessionSnapshot(state({ ended: { meter: "alpha", side: "both" } })).ok).toBe(false);
    expect(parseSessionSnapshot(state({ ended: null })).ok).toBe(false);
  });
});

describe("generated meters configs and decks (arbMetersConfig, arbMetersDeck)", () => {
  const arb = arbMetersConfig({ maxMeters: 24 }).chain((config) => fc.tuple(fc.constant(config), arbMetersDeck(config)));
  it("parse, re-parse unchanged, and fit their config", () => {
    fc.assert(
      fc.property(arb, ([config, deck]) => {
        expect(parseAppConfig(config)).toEqual({ ok: true, value: config });
        expect(parseDeck(deck)).toEqual({ ok: true, value: deck });
        expect(checkDeckAgainstConfig(deck, config)).toEqual([]);
      }),
      { numRuns: 200 },
    );
  });
});
