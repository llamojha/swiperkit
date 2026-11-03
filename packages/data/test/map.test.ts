import { describe, expect, it } from "vitest";
import type { CardMap, CatalogMap } from "@swiperkit/schema";
import { compileCardMap, compileCatalogMap, mapCard, mapCatalogItem } from "../src/pipeline/map.js";
import type { CompiledCardMap } from "../src/pipeline/map.js";

const BASE: CardMap = {
  id: "code",
  title: "name",
  source: { dataset: "sample-set", idField: "code" },
};

function card(map: Partial<CardMap> = {}, options?: { expectedFromCard: boolean }): CompiledCardMap {
  const result = compileCardMap({ ...BASE, ...map }, ["deck", "map"], options);
  if (!result.ok) throw new Error(result.error.map((e) => e.message).join("; "));
  return result.value;
}

function mapped(map: CompiledCardMap, record: Record<string, unknown>) {
  const outcome = mapCard(map, record);
  if (!outcome.ok) throw new Error(`dropped: ${outcome.reason}`);
  return outcome;
}

describe("mapCard fields (Req 11.1)", () => {
  it("maps a minimal record and applies schema defaults", () => {
    const outcome = mapped(card(), { code: "a1", name: "Alpha" });
    expect(outcome.item).toEqual({
      id: "a1",
      title: "Alpha",
      tags: [],
      traits: {},
      meta: {},
      source: { dataset: "sample-set", id: "a1" },
    });
    expect(outcome.warnings).toEqual([]);
  });

  it("maps every declared field from its value source", () => {
    const map = card({
      description: { template: "{brand} · {qty}" },
      explanation: "why",
      glyph: { const: "★" },
      category: "group",
      tags: "labels",
      traits: { heat: { field: "stats.heat", scale: [0, 10] }, fixed: { const: 0.25 } },
      meta: { grade: "grade", count: "stats.count", flag: { const: true } },
      image: { src: "pic", alt: { template: "Photo of {name}" } },
      source: { dataset: "sample-set", idField: "code", url: { template: "https://example.test/{code}" } },
    });
    const outcome = mapped(map, {
      code: 42,
      name: " Alpha ",
      brand: "Acme",
      qty: 3,
      why: "Because",
      group: "g1",
      labels: ["x", " y ", "x", 7, null, ""],
      stats: { heat: 5, count: 9 },
      grade: "b",
      pic: "https://example.test/a.png",
    });
    expect(outcome.item).toEqual({
      id: "42",
      title: "Alpha",
      description: "Acme · 3",
      explanation: "Because",
      glyph: "★",
      category: "g1",
      tags: ["x", "y", "7"],
      traits: { heat: 0.5, fixed: 0.25 },
      meta: { grade: "b", count: 9, flag: true },
      image: { src: "https://example.test/a.png", alt: "Photo of Alpha" },
      source: { dataset: "sample-set", id: "42", url: "https://example.test/42" },
    });
  });

  it("omits optional fields whose value is missing and keeps the card", () => {
    const map = card({
      description: "d",
      explanation: "e",
      glyph: "g",
      category: "c",
      tags: "t",
      traits: { heat: { field: "h", scale: [0, 1] } },
      meta: { k: "k" },
      source: { dataset: "sample-set", idField: "code", url: "u" },
    });
    const { item } = mapped(map, { code: "a", name: "A", h: "not a number", k: null, t: 5 });
    expect(item).toEqual({
      id: "a",
      title: "A",
      tags: [],
      traits: {},
      meta: {},
      source: { dataset: "sample-set", id: "a" },
    });
  });

  it("sets no key the map does not declare", () => {
    const { item } = mapped(card(), { code: "a", name: "A", extra: 1, description: "d", tags: ["x"], expected: "y" });
    expect(Object.keys(item).sort()).toEqual(["id", "meta", "source", "tags", "title", "traits"]);
  });

  it("reads expected only when the build asks for expected-from-card", () => {
    const record = { code: "a", name: "A", answer: " yes " };
    expect(mapped(card({ expected: "answer" }), record).item.expected).toBeUndefined();
    expect(mapped(card({ expected: "answer" }, { expectedFromCard: true }), record).item.expected).toBe("yes");
    expect(
      mapped(card({ expected: "answer" }, { expectedFromCard: true }), { code: "a", name: "A" }).item.expected,
    ).toBeUndefined();
  });

  it("is deterministic for the same record", () => {
    const map = card({ tags: "t", traits: { w: { field: "n", scale: [0, 3] } } });
    const record = { code: "a", name: "A", t: ["b", "a"], n: 1 };
    expect(mapCard(map, record)).toEqual(mapCard(map, record));
  });
});

describe("tags (Req 11.2)", () => {
  const map = card({ tags: "t" });
  const tagsOf = (value: unknown) => mapped(map, { code: "a", name: "A", t: value });

  it("keeps string and finite number elements, trimmed, deduplicated, in order", () => {
    expect(tagsOf(["b", " a ", "b", 2, 2, Number.NaN, true, ["z"], { k: 1 }, "", "  "]).item.tags).toEqual([
      "b",
      "a",
      "2",
    ]);
  });

  it("wraps a single string and ignores other types", () => {
    expect(tagsOf(" solo ").item.tags).toEqual(["solo"]);
    expect(tagsOf("  ").item.tags).toEqual([]);
    expect(tagsOf(5).item.tags).toEqual([]);
    expect(tagsOf({ a: 1 }).item.tags).toEqual([]);
    expect(tagsOf(undefined).item.tags).toEqual([]);
  });

  it("keeps 32 tags without a warning and cuts the 33rd with tags-truncated", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `t${i}`);
    expect(tagsOf(many(32)).warnings).toEqual([]);
    expect(tagsOf(many(32)).item.tags).toHaveLength(32);
    const cut = tagsOf(many(40));
    expect(cut.item.tags).toEqual(many(32));
    expect(cut.warnings).toEqual(["tags-truncated"]);
  });

  it("does not warn when duplicates alone exceed 32 entries", () => {
    const outcome = tagsOf(Array.from({ length: 50 }, () => "same"));
    expect(outcome.item.tags).toEqual(["same"]);
    expect(outcome.warnings).toEqual([]);
  });
});

describe("images (Req 9.4)", () => {
  it("keeps src and alt when both resolve", () => {
    const { item } = mapped(card({ image: { src: "pic", alt: "alt" } }), {
      code: "a",
      name: "A",
      pic: "p.png",
      alt: " An image ",
    });
    expect(item.image).toEqual({ src: "p.png", alt: "An image" });
  });

  it("omits the image and warns when alt is missing, never inventing alt text", () => {
    const outcome = mapped(card({ image: { src: "pic", alt: "alt" } }), { code: "a", name: "A", pic: "p.png" });
    expect(outcome.item.image).toBeUndefined();
    expect(outcome.warnings).toEqual(["image-without-alt"]);
  });

  it("keeps an empty alt for the { const: '' } decorative case", () => {
    const outcome = mapped(card({ image: { src: "pic", alt: { const: "" } } }), { code: "a", name: "A", pic: "p.png" });
    expect(outcome.item.image).toEqual({ src: "p.png", alt: "" });
    expect(outcome.warnings).toEqual([]);
  });

  it("treats the shorthand image as decorative", () => {
    expect(mapped(card({ image: "pic" }), { code: "a", name: "A", pic: "p.png" }).item.image).toEqual({
      src: "p.png",
      alt: "",
    });
    expect(mapped(card({ image: { template: "{base}/{file}" } }), { code: "a", name: "A", base: "u", file: "f" }).item.image)
      .toEqual({ src: "u/f", alt: "" });
  });

  it("omits the image silently when src is missing", () => {
    const outcome = mapped(card({ image: { src: "pic", alt: "alt" } }), { code: "a", name: "A", alt: "x" });
    expect(outcome.item.image).toBeUndefined();
    expect(outcome.warnings).toEqual([]);
  });
});

describe("drops (Req 9.1-9.5, 11.3, 11.4)", () => {
  const map = card({ source: { dataset: "sample-set", idField: "sid" } });

  it("drops missing-id, missing-title and missing-source-id", () => {
    expect(mapCard(map, { name: "A", sid: "s" })).toMatchObject({ ok: false, reason: "missing-id", sourceId: "s" });
    expect(mapCard(map, { code: "a", sid: "s" })).toMatchObject({ ok: false, reason: "missing-title", sourceId: "s" });
    const noSource = mapCard(map, { code: "a", name: "A" });
    expect(noSource).toMatchObject({ ok: false, reason: "missing-source-id" });
    expect(noSource).not.toHaveProperty("sourceId");
  });

  it.each([
    ["empty id", { code: "", name: "A", sid: "s" }],
    ["blank id", { code: "  ", name: "A", sid: "s" }],
    ["boolean id", { code: true, name: "A", sid: "s" }],
  ])("treats %s as missing-id", (_name, record) => {
    expect(mapCard(map, record)).toMatchObject({ ok: false, reason: "missing-id" });
  });

  it("records only the first reason when a record has several problems", () => {
    expect(mapCard(map, {})).toMatchObject({ ok: false, reason: "missing-id" });
    expect(mapCard(map, { sid: "s" })).toMatchObject({ ok: false, reason: "missing-id" });
    expect(mapCard(map, { code: "a" })).toMatchObject({ ok: false, reason: "missing-title" });
    expect(mapCard(map, { code: "bad id!", sid: "" })).toMatchObject({ ok: false, reason: "missing-title" });
    expect(mapCard(map, { code: "bad id!", name: "A" })).toMatchObject({ ok: false, reason: "missing-source-id" });
    expect(mapCard(map, { code: "bad id!", name: "", sid: "s" })).toMatchObject({ ok: false, reason: "missing-title" });
  });

  it("drops invalid-card with the first issue path, never rewriting the value", () => {
    const outcome = mapCard(map, { code: "bad id!", name: "A", sid: "s" });
    expect(outcome).toEqual({ ok: false, reason: "invalid-card", sourceId: "s", path: "id" });

    const long = "x".repeat(201);
    expect(mapCard(map, { code: "a", name: long, sid: "s" })).toMatchObject({
      ok: false,
      reason: "invalid-card",
      path: "title",
    });
  });

  it("reports nested issue paths", () => {
    const tagged = card({ tags: "t" });
    expect(mapCard(tagged, { code: "a", name: "A", t: ["x".repeat(65)] })).toMatchObject({
      reason: "invalid-card",
      path: "tags[0]",
    });
  });

  it("never throws for hostile records", () => {
    const getter = Object.defineProperty({}, "code", {
      enumerable: true,
      get() {
        throw new Error("boom");
      },
    });
    expect(mapCard(map, getter as Record<string, unknown>)).toMatchObject({ ok: false });
    expect(mapCard(map, Object.create(null) as Record<string, unknown>)).toMatchObject({ ok: false });
  });
});

describe("compileCardMap (Req 2.3)", () => {
  it("fails with invalid-template at each bad template's config path", () => {
    const result = compileCardMap(
      {
        ...BASE,
        description: { template: "{oops" },
        image: { src: { template: "{a" }, alt: { template: "ok {b}" } },
        meta: { k: { template: "}" } },
        source: { dataset: "sample-set", idField: "code", url: { template: "{ x }" } },
      },
      ["deck", "map"],
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.every((e) => e.code === "invalid-template")).toBe(true);
    expect(result.error.map((e) => e.path)).toEqual([
      ["deck", "map", "description", "template"],
      ["deck", "map", "source", "url", "template"],
      ["deck", "map", "image", "src", "template"],
      ["deck", "map", "meta", "k", "template"],
    ]);
  });

  it("reports a bad title template and uses the given base path for the catalog", () => {
    const result = compileCatalogMap(
      { ...BASE, title: { template: "{" }, traits: { w: { const: 1 } } },
      ["deck", "catalog", "map"],
    );
    expect(result).toMatchObject({
      ok: false,
      error: [{ code: "invalid-template", path: ["deck", "catalog", "map", "title", "template"] }],
    });
  });
});

describe("mapCatalogItem (Req 15.1, 15.2)", () => {
  const catalogMap: CatalogMap = {
    id: "code",
    title: "name",
    description: "blurb",
    image: "pic",
    traits: { warm: { field: "t.warm", scale: [0, 100] }, calm: { const: 0.5 } },
    source: { dataset: "sample-set", idField: "code" },
  };
  const compiled = (map: CatalogMap = catalogMap) => {
    const result = compileCatalogMap(map, ["deck", "catalog", "map"]);
    if (!result.ok) throw new Error("compile failed");
    return result.value;
  };

  it("maps id, title, description, image, traits and source only", () => {
    const outcome = mapCatalogItem(compiled(), {
      code: "i1",
      name: "Item",
      blurb: "About",
      pic: "p.png",
      t: { warm: 25 },
      extra: "ignored",
    });
    expect(outcome).toEqual({
      ok: true,
      warnings: [],
      item: {
        id: "i1",
        title: "Item",
        description: "About",
        image: { src: "p.png", alt: "" },
        traits: { warm: 0.25, calm: 0.5 },
        source: { dataset: "sample-set", id: "i1" },
      },
    });
  });

  it("drops no-traits before schema validation", () => {
    const onlyScaled = compiled({ ...catalogMap, traits: { warm: { field: "t.warm", scale: [0, 100] } } });
    expect(mapCatalogItem(onlyScaled, { code: "i1", name: "Item", t: { warm: "hot" } })).toEqual({
      ok: false,
      reason: "no-traits",
      sourceId: "i1",
    });
    // a record that would also fail the schema reports no-traits first
    expect(mapCatalogItem(onlyScaled, { code: "bad id!", name: "Item" })).toMatchObject({ reason: "no-traits" });
  });

  it("drops an item whose only combined traits are omitted, with the same function as the deck", () => {
    const combined = compiled({
      ...catalogMap,
      traits: { warm: { fields: ["t.a", "t.b"], combine: "mean", scale: [0, 10] } },
    });
    expect(mapCatalogItem(combined, { code: "i1", name: "Item", t: { a: 1, b: "2" } })).toMatchObject({ reason: "no-traits" });
    expect(mapCatalogItem(combined, { code: "i1", name: "Item", t: { a: 2, b: 8 } })).toMatchObject({
      ok: true,
      item: { traits: { warm: 0.5 } },
    });
  });

  it("keeps the required-field drop order ahead of no-traits", () => {
    const onlyScaled = compiled({ ...catalogMap, traits: { warm: { field: "t.warm", scale: [0, 100] } } });
    expect(mapCatalogItem(onlyScaled, { name: "Item" })).toMatchObject({ reason: "missing-id" });
    expect(mapCatalogItem(onlyScaled, { code: "i1" })).toMatchObject({ reason: "missing-title" });
  });

  it("drops invalid-card with the issue path", () => {
    expect(mapCatalogItem(compiled(), { code: "bad id!", name: "Item" })).toMatchObject({
      reason: "invalid-card",
      path: "id",
    });
  });
});
