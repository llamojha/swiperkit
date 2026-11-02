import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseAppConfig, parseDeck, parseDeckConfig } from "../src/api.js";
import type { Issue } from "../src/api.js";

type Path = (string | number)[];
type Json = Record<string, unknown>;

const SOURCE = { dataset: "alpha", idField: "code" };

function deckWith(traits: Json): Json {
  return {
    id: "alpha-deck",
    input: { path: "data/raw/items.json", format: "json" },
    map: { id: "code", title: "name", traits, source: SOURCE },
    select: { size: 24, seed: 2026 },
  };
}

function catalogWith(traits: Json): Json {
  return {
    ...deckWith({}),
    catalog: {
      input: { path: "data/raw/catalog.json", format: "json" },
      map: { id: "code", title: "name", traits, source: SOURCE },
    },
  };
}

const fixture = (): Json =>
  JSON.parse(readFileSync(new URL("./fixtures/valid/preference.json", import.meta.url), "utf8")) as Json;

function appWith(traits: Json): Json {
  const config = fixture();
  const deck = config["deck"] as Json;
  return { ...config, deck: { ...deck, map: { ...(deck["map"] as Json), traits } } };
}

type Where = { name: string; parse: (t: Json) => { ok: boolean; issues?: Issue[] }; prefix: Path };
const WHERE: Where[] = [
  { name: "deck.map", parse: (t) => parseDeckConfig(deckWith({ alpha: t })), prefix: ["map", "traits", "alpha"] },
  { name: "catalog.map", parse: (t) => parseDeckConfig(catalogWith({ alpha: t })), prefix: ["catalog", "map", "traits", "alpha"] },
  { name: "app config", parse: (t) => parseAppConfig(appWith({ alpha: t })), prefix: ["deck", "map", "traits", "alpha"] },
];

describe.each(WHERE)("trait sources in $name", ({ parse, prefix }) => {
  const valid: [string, Json][] = [
    ["field", { field: "a", scale: [0, 50] }],
    ["field reversed", { field: "a", scale: [50, 0] }],
    ["field negative bounds", { field: "a", scale: [-10, -2] }],
    ["difference", { fields: ["a", "b"], combine: "difference", scale: [-5, 5] }],
    ["mean of 2", { fields: ["a", "b"], combine: "mean", scale: [0, 1] }],
    ["mean of 8", { fields: ["a", "b", "c", "d", "e", "f", "g", "h"], combine: "mean", scale: [1, 0] }],
    ["const", { const: 0.5 }],
  ];
  it.each(valid)("accepts %s", (_name, source) => {
    expect(parse(source).ok).toBe(true);
  });

  const one = (source: unknown, code: string, rest: Path): void => {
    const result = parse(source as Json);
    expect(result.ok).toBe(false);
    expect(result.issues).toHaveLength(1);
    expect(result.issues?.[0]).toMatchObject({ code, path: [...prefix, ...rest] });
  };

  it.each([
    ["from == to", [5, 5]],
    ["NaN bound", [Number.NaN, 5]],
    ["Infinity bound", [0, Number.POSITIVE_INFINITY]],
    ["length 1", [5]],
    ["length 3", [0, 1, 2]],
  ])("reports bad-scale for %s", (_name, scale) => {
    one({ field: "a", scale }, "bad-scale", ["scale"]);
    one({ fields: ["a", "b"], combine: "difference", scale }, "bad-scale", ["scale"]);
  });

  it("reports bad-fields-count by combine", () => {
    one({ fields: ["a"], combine: "difference", scale: [0, 1] }, "bad-fields-count", ["fields"]);
    one({ fields: ["a", "b", "c"], combine: "difference", scale: [0, 1] }, "bad-fields-count", ["fields"]);
    one({ fields: ["a"], combine: "mean", scale: [0, 1] }, "bad-fields-count", ["fields"]);
    one({ fields: ["a", "b", "c", "d", "e", "f", "g", "h", "i"], combine: "mean", scale: [0, 1] }, "bad-fields-count", ["fields"]);
  });

  it("reports unknown-combine at the combine path", () => {
    one({ fields: ["a", "b"], combine: "sum", scale: [0, 1] }, "unknown-combine", ["combine"]);
  });

  it.each([
    ["field with fields", { field: "a", fields: ["a", "b"], combine: "mean", scale: [0, 1] }],
    ["combine without fields", { field: "a", combine: "mean", scale: [0, 1] }],
    ["fields without combine", { fields: ["a", "b"], scale: [0, 1] }],
    ["const with scale", { const: 0.5, scale: [0, 1] }],
    ["const with field", { const: 0.5, field: "a" }],
    ["missing scale", { field: "a" }],
    ["missing scale on combine", { fields: ["a", "b"], combine: "mean" }],
    ["unknown key", { field: "a", scale: [0, 1], weight: 2 }],
    ["empty object", {}],
  ])("rejects a mixed or malformed form: %s", (_name, source) => {
    one(source, "invalid-value", []);
  });

  it("reports a bad field path where it was written", () => {
    one({ fields: ["a", "__proto__"], combine: "difference", scale: [0, 1] }, "invalid-value", ["fields", 1]);
    one({ field: "__proto__", scale: [0, 1] }, "invalid-value", ["field"]);
  });

  it("keeps const in [0, 1]", () => {
    one({ const: 1.5 }, "invalid-value", ["const"]);
  });
});

describe("trait source compatibility", () => {
  it("parses the extended preference fixture with all four forms", () => {
    const parsed = parseAppConfig(fixture());
    expect(parsed.ok).toBe(true);
  });

  it("keeps Card and Deck shapes unchanged: a deck from any trait form parses", () => {
    const deck = {
      schemaVersion: "0.1.0",
      id: "alpha-deck",
      cards: [{ id: "c1", title: "One", traits: { alpha: 0.25, beta: 1, gamma: 0 }, source: { dataset: "alpha", id: "c1" } }],
    };
    expect(parseDeck(deck).ok).toBe(true);
  });
});
