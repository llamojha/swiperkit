import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseDeck, parseDeckConfig, runParse, stringifyDeck } from "../src/api.js";
import { stringifyCanonical } from "../src/canonical.js";
import { DeckConfigSchema } from "../src/deck-config.js";
import type { Issue } from "../src/api.js";

type Path = (string | number)[];

const SOURCE = { dataset: "alpha", idField: "code" };

function baseConfig(): Record<string, unknown> {
  return {
    id: "alpha-deck",
    input: { path: "data/raw/items.json", format: "json" },
    map: { id: "code", title: "name", source: SOURCE },
    select: { size: 24, seed: 2026 },
  };
}

function card(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { id, title: `Card ${id}`, source: { dataset: "alpha", id }, ...extra };
}

function deck(cards: unknown[], extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { schemaVersion: "0.1.0", id: "alpha-deck", cards, ...extra };
}

function failures(result: { ok: boolean; issues?: Issue[] }): Issue[] {
  if (result.ok || result.issues === undefined) throw new Error("expected a failure");
  return result.issues;
}

function paths(issues: Issue[]): Path[] {
  return issues.map((i) => i.path);
}

describe("parseDeck", () => {
  it("accepts an empty deck", () => {
    const result = parseDeck(deck([]));
    expect(result).toEqual({ ok: true, value: deck([]) });
  });

  it("applies card defaults for tags, traits and meta", () => {
    const result = parseDeck(deck([card("c1")]));
    if (!result.ok) throw new Error("expected success");
    expect(result.value.cards[0]).toMatchObject({ tags: [], traits: {}, meta: {} });
  });

  it("fails a duplicate card id at the second occurrence", () => {
    const issues = failures(parseDeck(deck([card("c1"), card("c2"), card("c1")])));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: "duplicate-id", path: ["cards", 2, "id"] });
  });

  it("fails a duplicate catalog id at the second occurrence", () => {
    const item = (id: string) => ({
      id,
      title: id,
      traits: { sweet: 0.5 },
      source: { dataset: "alpha", id },
    });
    const issues = failures(parseDeck(deck([], { catalog: [item("i1"), item("i1")] })));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: "duplicate-id", path: ["catalog", 1, "id"] });
  });

  it("fails a trait weight of 1.01 and of -0.01", () => {
    const high = failures(parseDeck(deck([card("c1", { traits: { sweet: 1.01 } })])));
    expect(paths(high)).toEqual([["cards", 0, "traits", "sweet"]]);
    expect(high[0]?.code).toBe("too-big");
    const low = failures(parseDeck(deck([card("c1", { traits: { sweet: -0.01 } })])));
    expect(paths(low)).toEqual([["cards", 0, "traits", "sweet"]]);
    expect(parseDeck(deck([card("c1", { traits: { a: 0, b: 1 } })])).ok).toBe(true);
  });

  it("fails an empty actions list and a duplicated action id", () => {
    const empty = failures(parseDeck(deck([card("c1", { actions: [] })])));
    expect(paths(empty)).toEqual([["cards", 0, "actions"]]);
    expect(empty[0]?.code).toBe("too-small");
    const dup = failures(parseDeck(deck([card("c1", { actions: ["yes", "no", "yes"] })])));
    expect(dup).toHaveLength(1);
    expect(dup[0]).toMatchObject({ code: "duplicate-id", path: ["cards", 0, "actions", 2] });
    expect(parseDeck(deck([card("c1", { actions: ["yes", "no"] })])).ok).toBe(true);
  });

  it("requires image.alt, and accepts an empty alt as decorative", () => {
    const missing = failures(parseDeck(deck([card("c1", { image: { src: "a.png" } })])));
    expect(paths(missing)).toEqual([["cards", 0, "image", "alt"]]);
    expect(parseDeck(deck([card("c1", { image: { src: "a.png", alt: "" } })])).ok).toBe(true);
  });

  it("rejects an unsupported schema version and unknown keys", () => {
    expect(paths(failures(parseDeck({ ...deck([]), schemaVersion: "9.0.0" })))).toEqual([
      ["schemaVersion"],
    ]);
    expect(paths(failures(parseDeck({ ...deck([]), extra: 1 })))).toEqual([["extra"]]);
  });

  it("rejects more than 1000 cards", () => {
    const cards = Array.from({ length: 1001 }, (_, i) => card(`c${i}`));
    expect(paths(failures(parseDeck(deck(cards))))).toEqual([["cards"]]);
  });

  it("never throws on odd input", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    for (const input of [null, undefined, 1, "x", [], cyclic, () => 1]) {
      expect(parseDeck(input).ok).toBe(false);
    }
  });
});

describe("parseDeckConfig", () => {
  it("accepts a minimal config", () => {
    expect(parseDeckConfig(baseConfig()).ok).toBe(true);
  });

  it("accepts map.image as { src, alt } and as a single value source", () => {
    const withImage = (image: unknown) => parseDeckConfig({ ...baseConfig(), map: { ...(baseConfig().map as object), image } });
    expect(withImage("image_url").ok).toBe(true);
    expect(withImage({ template: "{base}/{code}.png" }).ok).toBe(true);
    expect(withImage({ const: "x.png" }).ok).toBe(true);
    expect(withImage({ src: "image_url", alt: { template: "{name} photo" } }).ok).toBe(true);
    expect(withImage({ src: "image_url", alt: { const: "" } }).ok).toBe(true);
  });

  it("rejects a map.image object that is neither shape", () => {
    const result = parseDeckConfig({
      ...baseConfig(),
      map: { ...(baseConfig().map as object), image: { src: "image_url" } },
    });
    const issues = failures(result);
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues) expect(issue.path.slice(0, 2)).toEqual(["map", "image"]);
  });

  it("accepts a map with every optional source", () => {
    const result = parseDeckConfig({
      ...baseConfig(),
      map: {
        id: "code",
        title: "name_field",
        description: { template: "{brands} · {quantity}" },
        image: "image_field",
        tags: "categories_tags",
        category: "group_field",
        meta: { grade: "grade_field" },
        traits: { gamma: { field: "stats.gamma_value", scale: [0, 50] } },
        source: { dataset: "alpha", idField: "code" },
      },
      select: {
        filter: { all: [{ field: "lang", eq: "en" }, { field: "image_field", exists: true }] },
        balanceBy: "expected",
        size: 24,
        seed: 2026,
        dedupeBy: "title",
      },
    });
    expect(result.ok).toBe(true);
  });

  it("checks value sources, trait sources and select bounds", () => {
    const bad = (patch: Record<string, unknown>) => parseDeckConfig({ ...baseConfig(), ...patch });
    const map = (patch: Record<string, unknown>) => bad({ map: { ...(baseConfig().map as object), ...patch } });
    expect(paths(failures(map({ title: { template: "" } })))[0]?.slice(0, 2)).toEqual(["map", "title"]);
    expect(paths(failures(map({ traits: { gamma: { field: "x", scale: [5, 5] } } })))).toEqual([
      ["map", "traits", "gamma", "scale"],
    ]);
    expect(map({ traits: { gamma: { const: 1 } } }).ok).toBe(true);
    expect(map({ traits: { gamma: { const: 1.5 } } }).ok).toBe(false);
    expect(paths(failures(bad({ select: { size: 0, seed: 1 } })))).toEqual([["select", "size"]]);
    expect(paths(failures(bad({ select: { size: 1001, seed: 1 } })))).toEqual([["select", "size"]]);
    expect(paths(failures(bad({ select: { size: 5, seed: 2 ** 32 } })))).toEqual([["select", "seed"]]);
    expect(paths(failures(bad({ select: { size: 5 } })))).toEqual([["select", "seed"]]);
    expect(paths(failures(bad({ extra: true })))).toEqual([["extra"]]);
  });

  it("requires a non-empty traits record in catalog.map", () => {
    const catalog = (traits: unknown) =>
      parseDeckConfig({
        ...baseConfig(),
        catalog: {
          input: { path: "data/raw/catalog.json", format: "json" },
          map: { id: "code", title: "name", traits, source: SOURCE },
        },
      });
    expect(catalog({ sweet: { const: 0.5 } }).ok).toBe(true);
    expect(paths(failures(catalog({})))).toEqual([["catalog", "map", "traits"]]);
    expect(catalog(undefined).ok).toBe(false);
  });
});

describe("stringifyCanonical and stringifyDeck", () => {
  it("sorts nested keys, keeps array order and ends with one newline", () => {
    const text = stringifyCanonical({ b: 1, a: { d: [3, 1, 2], c: null }, "": true });
    expect(text).toBe(
      '{\n  "": true,\n  "a": {\n    "c": null,\n    "d": [\n      3,\n      1,\n      2\n    ]\n  },\n  "b": 1\n}\n',
    );
    expect(text.endsWith("}\n")).toBe(true);
    expect(text.endsWith("\n\n")).toBe(false);
  });

  it("matches JSON.stringify on already sorted input", () => {
    const value = { a: [1, { x: "é", y: [] }, {}], b: "line\nbreak \u2028 \"q\"", c: -0.5 };
    expect(stringifyCanonical(value)).toBe(`${JSON.stringify(value, null, 2)}\n`);
  });

  it("orders keys by code point, not by UTF-16 code unit", () => {
    // U+FF5E sorts before U+1F600 by code point, but after it by UTF-16 code unit.
    const text = stringifyCanonical({ "\u{1F600}": 1, "\uFF5E": 2 });
    expect(text.indexOf("\uFF5E")).toBeLessThan(text.indexOf("\u{1F600}"));
  });

  it("keeps a __proto__ key", () => {
    const value = JSON.parse('{"b":1,"__proto__":{"z":1}}') as never;
    const text = stringifyCanonical(value);
    expect(text.indexOf("__proto__")).toBeLessThan(text.indexOf('"b"'));
    expect(JSON.parse(text)).toEqual(JSON.parse('{"b":1,"__proto__":{"z":1}}'));
  });

  it("gives identical text for shuffled key order and round-trips", () => {
    const a = { x: 1, y: { q: [1, 2], p: "s" } };
    const b = { y: { p: "s", q: [1, 2] }, x: 1 };
    expect(stringifyCanonical(a)).toBe(stringifyCanonical(b));
    expect(JSON.parse(stringifyCanonical(a))).toEqual(a);
  });

  it("stringifyDeck equals stringifyCanonical on a parsed deck and parses back to it", () => {
    const parsed = parseDeck(
      deck([card("c2", { traits: { b: 0.5, a: 1 } }), card("c1", { tags: ["t"] })], {
        build: { size: 2, seed: 7 },
      }),
    );
    if (!parsed.ok) throw new Error("expected success");
    const text = stringifyDeck(parsed.value);
    expect(text).toBe(stringifyCanonical(parsed.value as never));
    expect(text.endsWith("}\n")).toBe(true);
    const again = parseDeck(JSON.parse(text));
    expect(again).toEqual({ ok: true, value: parsed.value });
    expect(text.indexOf('"build"')).toBeLessThan(text.indexOf('"cards"'));
    expect(text.indexOf('"a"')).toBeLessThan(text.indexOf('"b"'));
  });
});

describe("deckConfigChecks", () => {
  const withInput = (input: unknown) => parseDeckConfig({ ...baseConfig(), input });
  const catalogConfig = (catalog: Record<string, unknown>) =>
    parseDeckConfig({
      ...baseConfig(),
      catalog: {
        input: { path: "data/raw/catalog.json", format: "json" },
        map: { id: "code", title: "name", traits: { sweet: { const: 0.5 } }, source: SOURCE },
        ...catalog,
      },
    });

  it("reports records-at-format for jsonl and csv at the recordsAt path", () => {
    for (const format of ["jsonl", "csv"]) {
      const issues = failures(withInput({ path: "x", format, recordsAt: "items" }));
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({ code: "records-at-format", path: ["input", "recordsAt"] });
    }
  });

  it("accepts recordsAt with json, and jsonl or csv without recordsAt", () => {
    expect(withInput({ path: "x", format: "json", recordsAt: "data.items" }).ok).toBe(true);
    expect(withInput({ path: "x", format: "jsonl" }).ok).toBe(true);
    expect(withInput({ path: "x", format: "csv" }).ok).toBe(true);
  });

  it("checks catalog.input.recordsAt the same way", () => {
    const issues = failures(
      catalogConfig({ input: { path: "c", format: "csv", recordsAt: "items" } }),
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      code: "records-at-format",
      path: ["catalog", "input", "recordsAt"],
    });
    expect(catalogConfig({ input: { path: "c", format: "json", recordsAt: "items" } }).ok).toBe(true);
  });

  it("reports both records-at-format issues when both inputs are wrong", () => {
    const result = parseDeckConfig({
      ...baseConfig(),
      input: { path: "x", format: "csv", recordsAt: "a" },
      catalog: {
        input: { path: "c", format: "jsonl", recordsAt: "b" },
        map: { id: "code", title: "name", traits: { sweet: { const: 0.5 } }, source: SOURCE },
      },
    });
    expect(paths(failures(result))).toEqual([
      ["input", "recordsAt"],
      ["catalog", "input", "recordsAt"],
    ]);
  });

  it("rejects catalog.select.balanceBy expected at its own path", () => {
    const issues = failures(catalogConfig({ select: { balanceBy: "expected" } }));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      code: "catalog-balance-by-expected",
      path: ["catalog", "select", "balanceBy"],
    });
  });

  it("accepts a catalog select with a field balanceBy, with and without size and seed", () => {
    expect(catalogConfig({ select: { balanceBy: "category" } }).ok).toBe(true);
    expect(catalogConfig({ select: { size: 10, seed: 3, dedupeBy: "title" } }).ok).toBe(true);
  });

  it("allows balanceBy expected on the deck select (the mode check belongs to the app config)", () => {
    const result = parseDeckConfig({ ...baseConfig(), select: { size: 5, seed: 1, balanceBy: "expected" } });
    expect(result.ok).toBe(true);
  });

  it("accepts a catalog with its own input and no select", () => {
    const result = catalogConfig({});
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.catalog?.select).toBeUndefined();
  });

  it("reports under [\"deck\", ...] when nested in an app config", () => {
    const AppLike = z.strictObject({ deck: DeckConfigSchema });
    const wrongInput = runParse(AppLike, {
      deck: { ...baseConfig(), input: { path: "x", format: "csv", recordsAt: "items" } },
    });
    expect(paths(failures(wrongInput))).toEqual([["deck", "input", "recordsAt"]]);
    const wrongBalance = runParse(AppLike, {
      deck: {
        ...baseConfig(),
        catalog: {
          input: { path: "c", format: "json" },
          map: { id: "code", title: "name", traits: { sweet: { const: 0.5 } }, source: SOURCE },
          select: { balanceBy: "expected" },
        },
      },
    });
    const issues = failures(wrongBalance);
    expect(issues[0]).toMatchObject({
      code: "catalog-balance-by-expected",
      path: ["deck", "catalog", "select", "balanceBy"],
    });
  });
});
