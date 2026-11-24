// Lessons as data: card field, deck map, result strategy and their issue codes (Req 2.4, 5.1 to 5.3, 6.1, N5).
import { describe, expect, it } from "vitest";
import { checkDeckAgainstConfig, parseAppConfig, parseDeck, stringifyDeck } from "../src/api.js";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- test helper over untyped fixtures

const base = (): Json => ({
  schemaVersion: "0.1.0",
  app: { id: "alpha-app", name: "Alpha", instruction: "Keep every bar above zero." },
  mode: "meters",
  deck: {
    id: "alpha-deck",
    input: { path: "data/raw/items.csv", format: "csv" },
    map: {
      id: "code",
      title: "name",
      lessons: { yes: "lesson_yes", no: { const: "Fixed line." } },
      meters: { yes: { alpha: "yes_alpha" }, no: { alpha: "no_alpha" } },
      source: { dataset: "alpha", idField: "code" },
    },
    select: { size: 10, seed: 1 },
  },
  actions: [
    { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
    { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
  ],
  meters: { items: [{ id: "alpha", label: "Alpha" }] },
  order: { strategy: "shuffle" },
  result: [{ strategy: "meter-summary" }, { strategy: "lessons" }],
  theme: { id: "alpha-theme" },
});
const edit = (f: (c: Json) => void): Json => {
  const c = base();
  f(c);
  return c;
};
const codes = (input: unknown) => {
  const r = parseAppConfig(input);
  return r.ok ? [] : r.issues.map((i) => `${i.code} ${i.path.join(".")}`);
};
const classification = (f: (c: Json) => void): Json => {
  const { meters: _m, ...rest } = base();
  const c: Json = {
    ...rest,
    mode: "classification",
    expected: { from: "card" },
    effects: { onCorrect: [], onWrong: [] },
    result: [{ strategy: "score-summary" }],
    deck: { ...rest["deck"], map: { id: "code", title: "name", expected: "answer", source: { dataset: "alpha", idField: "code" } } },
  };
  f(c);
  return c;
};

describe("lessons config", () => {
  it("parses, and the lessons strategy limit defaults to 3", () => {
    const r = parseAppConfig(base());
    expect(r.ok && r.value.result[1]).toEqual({ strategy: "lessons", limit: 3 });
  });

  it.each([1, 8])("accepts limit %i", (limit) => {
    expect(codes(edit((c) => (c["result"][1] = { strategy: "lessons", limit })))).toEqual([]);
  });

  it.each([0, 9, 1.5, "3"])("rejects limit %s", (limit) => {
    expect(codes(edit((c) => (c["result"][1] = { strategy: "lessons", limit }))).length).toBeGreaterThan(0);
  });

  it("missing-lessons-map when neither map.lessons nor map.explanation exists", () => {
    expect(codes(edit((c) => delete c["deck"].map.lessons))).toEqual(["missing-lessons-map result.1.strategy"]);
  });

  it("the explanation alone satisfies the lessons strategy", () => {
    expect(
      codes(
        edit((c) => {
          delete c["deck"].map.lessons;
          c["deck"].map.explanation = "note";
        }),
      ),
    ).toEqual([]);
  });

  it("strategy-mode-mismatch for lessons outside meters mode", () => {
    expect(codes(classification((c) => c["result"].push({ strategy: "lessons" })))).toEqual(["strategy-mode-mismatch result.1.strategy"]);
  });

  it("strategy-mode-mismatch for a classification strategy in meters mode", () => {
    expect(codes(edit((c) => c["result"].push({ strategy: "score-summary" })))).toEqual(["strategy-mode-mismatch result.2.strategy"]);
  });

  it("duplicate-strategy when lessons repeats", () => {
    expect(codes(edit((c) => c["result"].push({ strategy: "lessons", limit: 2 })))).toEqual(["duplicate-strategy result.2.strategy"]);
  });

  it("meters-map-wrong-mode for map.lessons in another mode", () => {
    expect(codes(classification((c) => (c["deck"].map.lessons = { yes: "x" })))).toEqual(["meters-map-wrong-mode deck.map.lessons"]);
  });

  it("unknown-action for a lessons map key that is not declared", () => {
    expect(codes(edit((c) => (c["deck"].map.lessons.maybe = "x")))).toEqual(["unknown-action deck.map.lessons.maybe"]);
  });
});

describe("lessons on cards", () => {
  const config = () => {
    const r = parseAppConfig(base());
    if (!r.ok) throw new Error("config");
    return r.value;
  };
  const deck = (card: Json) => {
    const r = parseDeck({
      schemaVersion: "0.1.0",
      id: "alpha-deck",
      cards: [{ id: "a", title: "A", source: { dataset: "alpha", id: "a" }, meters: { yes: { alpha: 1 }, no: { alpha: 0 } }, ...card }],
    });
    if (!r.ok) throw new Error(JSON.stringify(r.issues));
    return r.value;
  };

  it("accepts a line per action, and a card with only some actions", () => {
    expect(checkDeckAgainstConfig(deck({ lessons: { yes: "Because." } }), config())).toEqual([]);
  });

  it("is absent unless set, so a card keeps its bytes", () => {
    expect(stringifyDeck(deck({}))).not.toContain("lessons");
  });

  it.each([
    ["an empty line", { yes: "" }],
    ["a line of 301 characters", { yes: "x".repeat(301) }],
    ["a bad action id", { "Yes!": "x" }],
  ])("rejects %s at parse time", (_n, lessons) => {
    const r = parseDeck({ schemaVersion: "0.1.0", id: "d", cards: [{ id: "a", title: "A", source: { dataset: "alpha", id: "a" }, lessons }] });
    expect(r.ok).toBe(false);
  });

  it("accepts a line of exactly 300 characters", () => {
    expect(checkDeckAgainstConfig(deck({ lessons: { yes: "x".repeat(300) } }), config())).toEqual([]);
  });

  it("unknown-action for a lines key that is not declared", () => {
    expect(checkDeckAgainstConfig(deck({ lessons: { maybe: "x" } }), config()).map((i) => i.code)).toEqual(["unknown-action"]);
  });

  it("lessons-not-allowed in another mode", () => {
    const r = parseAppConfig(classification(() => undefined));
    if (!r.ok) throw new Error("config");
    const d = deck({ meters: undefined, expected: "yes", lessons: { yes: "x" } });
    expect(checkDeckAgainstConfig(d, r.value).map((i) => i.code)).toEqual(["lessons-not-allowed"]);
  });
});
