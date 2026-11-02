import { createRng, shuffle } from "@swiperkit/core";
import { describe, expect, it } from "vitest";
import { buildFromRecords } from "../src/index.js";
import type { BuildResult, SourceRecord } from "../src/index.js";
import { createCollector } from "../src/pipeline/collect.js";
import type { Candidate } from "../src/pipeline/collect.js";
import { selectCandidates } from "../src/pipeline/select.js";

// ---------------------------------------------------------------------------------------------
// Fixtures: domain-free configs and records
// ---------------------------------------------------------------------------------------------

type Json = Record<string, unknown>;

const ACTIONS = [
  { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
  { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
];

function deckBlock(overrides: Json = {}): Json {
  return {
    id: "alpha",
    input: { path: "items.jsonl", format: "jsonl" },
    map: {
      id: "code",
      title: "name",
      category: "kind",
      tags: "labels",
      source: { dataset: "alpha-set", idField: "code" },
    },
    select: { size: 20, seed: 7 },
    ...overrides,
  };
}

function classification(deck: Json = {}, expected: Json = { from: "card" }): Json {
  return {
    schemaVersion: "0.1.0",
    app: { id: "alpha-app", name: "Alpha App", instruction: "Pick one." },
    mode: "classification",
    deck: deckBlock(deck),
    actions: ACTIONS,
    expected,
    effects: { onCorrect: [{ score: 1 }], onWrong: [] },
    order: { strategy: "sequential" },
    result: [{ strategy: "score-summary" }],
    theme: { id: "alpha-theme" },
  };
}

const RULES: Json = {
  rules: [
    { when: { field: "category", eq: "red" }, action: "yes" },
    { when: { field: "category", in: ["green", "blue"] }, action: "no" },
    { when: { field: "category", exists: true }, action: "yes" },
  ],
  otherwise: "skip-card",
};

function preference(deck: Json = {}, result: Json[] = [{ strategy: "recommend", topN: 3 }]): Json {
  return {
    schemaVersion: "0.1.0",
    app: { id: "beta-app", name: "Beta App", instruction: "Pick one." },
    mode: "preference",
    deck: deckBlock({
      map: {
        id: "code",
        title: "name",
        traits: { warm: { field: "level", scale: [0, 10] } },
        source: { dataset: "beta-set", idField: "code" },
      },
      catalog: {
        input: { path: "catalog.csv", format: "csv" },
        map: {
          id: "code",
          title: "name",
          traits: { warm: { field: "level", scale: [0, 10] } },
          source: { dataset: "beta-set", idField: "code" },
        },
      },
      ...deck,
    }),
    actions: ACTIONS,
    traits: { items: [{ id: "warm", label: "Warm" }] },
    effects: { yes: [{ traits: 0.2 }], no: [{ traits: -0.2 }] },
    order: { strategy: "sequential" },
    result,
    theme: { id: "beta-theme" },
  };
}

const records = (...values: unknown[]): SourceRecord[] => values.map((value, index) => ({ index, value }));

function mustOk(result: BuildResult) {
  if (!result.ok) throw new Error(`build failed: ${JSON.stringify(result.errors)}`);
  return result.value;
}

const card = (code: string, kind: string | undefined, extra: Json = {}): Json => ({
  code,
  name: `Name ${code}`,
  ...(kind === undefined ? {} : { kind }),
  ...extra,
});

// ---------------------------------------------------------------------------------------------
// 3.1 expected answers
// ---------------------------------------------------------------------------------------------

describe("expected answers (Req 12)", () => {
  it("sets expected from the first matching rule, counts hits per rule and drops undecided cards", () => {
    const out = mustOk(
      buildFromRecords({
        config: classification({}, RULES),
        records: records(
          card("a", "red"),
          card("b", "green"),
          card("c", "blue"),
          card("d", "purple"), // third rule
          card("e", undefined), // no category: no rule
          card("f", "red"),
        ),
      }),
    );
    expect(out.deck.cards.map((c) => [c.id, c.expected])).toEqual([
      ["a", "yes"],
      ["b", "no"],
      ["c", "no"],
      ["d", "yes"],
      ["f", "yes"],
    ]);
    expect(out.report.deck.drops).toEqual({ "no-rule-matched": 1 });
    expect(out.report.expected).toEqual({
      rules: [
        { index: 0, action: "yes", matched: 2 },
        { index: 1, action: "no", matched: 2 },
        { index: 2, action: "yes", matched: 1 },
      ],
      undecided: 1,
      selectedByAction: { yes: 3, no: 2 },
    });
  });

  it("reads expected from the card for { from: 'card' }: missing and unknown values are dropped", () => {
    const config = classification();
    (config["deck"] as Json)["map"] = {
      ...((config["deck"] as Json)["map"] as Json),
      expected: "answer",
    };
    const out = mustOk(
      buildFromRecords({
        config,
        records: records(
          card("a", "red", { answer: "yes" }),
          card("b", "red"),
          card("c", "red", { answer: "maybe" }),
          card("d", "red", { answer: "no" }),
        ),
      }),
    );
    expect(out.deck.cards.map((c) => [c.id, c.expected])).toEqual([
      ["a", "yes"],
      ["d", "no"],
    ]);
    expect(out.report.deck.drops).toEqual({ "missing-expected": 1, "unknown-expected": 1 });
    expect(out.report.deck.samples["unknown-expected"]).toEqual([{ index: 2, sourceId: "c" }]);
    expect(out.report.expected?.rules).toBeUndefined();
  });

  it("ignores map.expected when rules decide (Req 11.1)", () => {
    const config = classification({}, RULES);
    (config["deck"] as Json)["map"] = {
      ...((config["deck"] as Json)["map"] as Json),
      expected: "answer",
    };
    const out = mustOk(
      buildFromRecords({ config, records: records(card("a", "red", { answer: "no" })) }),
    );
    expect(out.deck.cards[0]?.expected).toBe("yes");
  });

  it("sets no expected in preference mode and omits the expected report section", () => {
    const out = mustOk(
      buildFromRecords({
        config: preference({}, [{ strategy: "trait-profile", archetypes: { warm: "Warm" }, fallback: "Mixed" }]),
        records: records({ code: "a", name: "A", level: 5, answer: "yes" }),
        catalogRecords: records({ code: "c", name: "C", level: 8 }),
      }),
    );
    expect(out.deck.cards[0]).not.toHaveProperty("expected");
    expect(out.report.expected).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------
// 3.2 duplicates
// ---------------------------------------------------------------------------------------------

describe("duplicate ids and dedupeBy (Req 13)", () => {
  const run = (dedupeBy: string | undefined, values: unknown[]) =>
    mustOk(
      buildFromRecords({
        config: classification({ select: { size: 20, seed: 7, ...(dedupeBy === undefined ? {} : { dedupeBy }) } }, RULES),
        records: records(...values),
      }),
    );

  it("drops a later card with a kept card's id and keeps the first", () => {
    const out = run(undefined, [card("a", "red", { name: "First" }), card("a", "green", { name: "Second" })]);
    expect(out.deck.cards.map((c) => c.title)).toEqual(["First"]);
    expect(out.report.deck.drops).toEqual({ "duplicate-id": 1 });
  });

  it("dedupes on the mapped value with canonical equality, first kept", () => {
    const out = run("title", [
      card("a", "red", { name: "Same" }),
      card("b", "red", { name: "Same" }),
      card("c", "red", { name: "Other" }),
    ]);
    expect(out.deck.cards.map((c) => c.id)).toEqual(["a", "c"]);
    expect(out.report.deck.drops).toEqual({ duplicate: 1 });
    expect(out.report.deck.samples["duplicate"]).toEqual([{ index: 1, sourceId: "b", path: "title" }]);
  });

  it("compares arrays and objects by canonical JSON, not by identity or key order", () => {
    const out = run("tags", [
      card("a", "red", { labels: ["x", "y"] }),
      card("b", "red", { labels: ["x", "y"] }),
      card("c", "red", { labels: ["y", "x"] }),
    ]);
    expect(out.deck.cards.map((c) => c.id)).toEqual(["a", "c"]);
  });

  it("never dedupes a missing value", () => {
    const out = run("description", [card("a", "red"), card("b", "red"), card("c", "red")]);
    expect(out.deck.cards.map((c) => c.id)).toEqual(["a", "b", "c"]);
  });

  it("does not let a dropped card claim a dedupe value", () => {
    const out = run("title", [
      card("a", "red", { name: "Same" }),
      card("a", "red", { name: "Other" }), // duplicate-id: its title must stay free
      card("b", "red", { name: "Other" }),
    ]);
    expect(out.deck.cards.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("counts a card only once when it is both undecided and duplicate: the earlier step wins", () => {
    const out = run("title", [card("a", "red"), card("a", undefined)]);
    expect(out.report.deck.drops).toEqual({ "no-rule-matched": 1 });
  });
});

// ---------------------------------------------------------------------------------------------
// 3.3 selection
// ---------------------------------------------------------------------------------------------

const cand = (index: number, item: Json): Candidate<Json> => ({ index, item });

describe("selectCandidates (Req 14)", () => {
  const many = Array.from({ length: 10 }, (_, i) => cand(i, { id: `c${i}`, category: i < 6 ? "b" : i < 9 ? "a" : "C" }));

  it("takes the first `size` of the seeded shuffle, returned in record order", () => {
    const { selected, groups } = selectCandidates(many, { size: 4, seed: 99 });
    const expected = shuffle(many, createRng(99)).slice(0, 4).map((c) => c.index).sort((a, b) => a - b);
    expect(selected.map((c) => c.index)).toEqual(expected);
    expect(groups).toBeUndefined();
  });

  it("selects every candidate, in record order, when there are `size` or fewer", () => {
    const { selected } = selectCandidates(many, { size: 10, seed: 1 });
    expect(selected.map((c) => c.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("round-robins over key-sorted groups and exhausts small groups", () => {
    // groups by code point: "C" < "a" < "b"; available C=1, a=3, b=6
    const { selected, groups } = selectCandidates(many, { balanceBy: "category", size: 7, seed: 3 });
    expect(groups).toEqual([
      { key: "C", available: 1, selected: 1 },
      { key: "a", available: 3, selected: 3 },
      { key: "b", available: 6, selected: 3 },
    ]);
    expect(selected).toHaveLength(7);
    expect(selected.map((c) => c.index)).toEqual([...selected.map((c) => c.index)].sort((a, b) => a - b));
  });

  it("stops mid-round at `size`, so non-exhausted groups differ by at most one", () => {
    const { groups } = selectCandidates(many, { balanceBy: "category", size: 5, seed: 3 });
    // round 0 takes C, a, b; round 1 takes C? exhausted, then a, then size reached before b
    expect(groups?.map((g) => g.selected)).toEqual([1, 2, 2]);
  });

  it("orders keys by code point, not UTF-16 code unit", () => {
    const items = [
      cand(0, { k: "\u{1F600}" }), // U+1F600: surrogate pair, code unit 0xD83D
      cand(1, { k: "\uFF21" }), // U+FF21
      cand(2, { k: "" }),
    ];
    const { groups } = selectCandidates(items, { balanceBy: "k", size: 3, seed: 1 });
    expect(groups?.map((g) => g.key)).toEqual(["", "\uFF21", "\u{1F600}"]);
  });

  it("uses the first element of an array, the string form of a number and '' when missing", () => {
    const items = [
      cand(0, { k: ["x", "y"] }),
      cand(1, { k: 5 }),
      cand(2, {}),
      cand(3, { k: true }),
      cand(4, { k: Number.NaN }),
    ];
    const { groups } = selectCandidates(items, { balanceBy: "k", size: 5, seed: 1 });
    expect(groups).toEqual([
      { key: "", available: 3, selected: 3 },
      { key: "5", available: 1, selected: 1 },
      { key: "x", available: 1, selected: 1 },
    ]);
  });

  it("is a pure function of candidates, options and seed", () => {
    const a = selectCandidates(many, { balanceBy: "category", size: 4, seed: 5 });
    const b = selectCandidates(many, { balanceBy: "category", size: 4, seed: 5 });
    expect(a).toEqual(b);
  });

  it("warns shortfall when fewer candidates than size exist", () => {
    const out = mustOk(
      buildFromRecords({
        config: classification({ select: { size: 5, seed: 1 } }, RULES),
        records: records(card("a", "red"), card("b", "green")),
      }),
    );
    expect(out.report.warnings.find((w) => w.code === "shortfall")).toEqual({
      code: "shortfall",
      count: 3,
      message: "deck selected 2 of 5 requested cards",
    });
  });
});

describe("collector step order (design 'Per-record order')", () => {
  it("applies decide before the duplicate checks and counts each record once", () => {
    const mapped = (code: string) => ({ ok: true as const, item: { id: code, source: { id: code } }, warnings: [] });
    const collector = createCollector({
      map: (record) => mapped(String(record["code"])),
      decide: (item) => (item.id === "x" ? { ok: false, reason: "no-rule-matched" } : { ok: true, item }),
    });
    for (const code of ["x", "a", "a"]) collector.push({ index: 0, value: { code } });
    const { counts, drops } = collector.finish();
    expect(counts).toEqual({ read: 3, filteredOut: 0, dropped: 2, candidates: 1 });
    expect(drops).toEqual({ "no-rule-matched": 1, "duplicate-id": 1 });
  });
});

// ---------------------------------------------------------------------------------------------
// 3.4 catalog
// ---------------------------------------------------------------------------------------------

describe("catalog section (Req 15, 2.4, 4.4)", () => {
  const catalogRows = Array.from({ length: 12 }, (_, i) => ({ code: `c${i}`, name: `C ${i}`, level: i % 11 }));

  it("builds the catalog from its own input with size 1000 and the deck seed by default", () => {
    const out = mustOk(
      buildFromRecords({
        config: preference(),
        records: records({ code: "a", name: "A", level: 4 }),
        catalogRecords: records(...catalogRows),
      }),
    );
    expect(out.deck.catalog).toHaveLength(12);
    expect(out.report.catalog?.counts).toMatchObject({ requested: 1000, selected: 12, candidates: 12 });
    expect(out.report.catalog?.input).toEqual({ path: "catalog.csv", format: "csv" });
    // an absent size is "everything up to 1000": no shortfall
    const shortfall = out.report.warnings.find((w) => w.code === "shortfall");
    expect(shortfall?.message).toBe("deck selected 1 of 20 requested cards");
  });

  it("uses catalog.select size and seed when given, and reports a configured shortfall", () => {
    const config = preference({
      catalog: {
        input: { path: "catalog.csv", format: "csv" },
        map: {
          id: "code",
          title: "name",
          traits: { warm: { field: "level", scale: [0, 10] } },
          source: { dataset: "beta-set", idField: "code" },
        },
        select: { size: 20, seed: 11 },
      },
    });
    const out = mustOk(
      buildFromRecords({
        config,
        records: records({ code: "a", name: "A", level: 4 }),
        catalogRecords: records(...catalogRows),
      }),
    );
    expect(out.report.catalog?.counts).toMatchObject({ requested: 20, selected: 12 });
    expect(out.report.warnings.find((w) => w.code === "shortfall")?.message).toContain(
      "catalog selected 12 of 20 requested items",
    );
  });

  it("drops catalog items without traits as no-traits", () => {
    const out = mustOk(
      buildFromRecords({
        config: preference(),
        records: records({ code: "a", name: "A", level: 4 }),
        catalogRecords: records({ code: "c1", name: "C1" }, { code: "c2", name: "C2", level: 3 }),
      }),
    );
    expect(out.report.catalog?.drops).toEqual({ "no-traits": 1 });
    expect(out.deck.catalog?.map((c) => c.id)).toEqual(["c2"]);
  });

  it("omits catalog from the deck when the config has none", () => {
    const out = mustOk(buildFromRecords({ config: classification({}, RULES), records: records(card("a", "red")) }));
    expect(out.deck).not.toHaveProperty("catalog");
    expect(out.report.catalog).toBeUndefined();
  });

  it("rejects balanceBy 'expected' on the catalog as invalid-config before reading any input", () => {
    const config = preference();
    const catalog = (config["deck"] as Json)["catalog"] as Json;
    catalog["select"] = { balanceBy: "expected" };
    const iterated: string[] = [];
    const result = buildFromRecords({
      config,
      records: (function* () {
        iterated.push("records");
        yield* [];
      })(),
      catalogRecords: [],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual([
      expect.objectContaining({
        code: "invalid-config",
        path: ["deck", "catalog", "select", "balanceBy"],
        details: { code: "catalog-balance-by-expected" },
      }),
    ]);
    expect(iterated).toEqual([]);
  });

  it.each(["jsonl", "csv"])("rejects recordsAt with format %s as invalid-config records-at-format", (format) => {
    const config = classification({ input: { path: `items.${format}`, format, recordsAt: "rows" } }, RULES);
    const result = buildFromRecords({ config, records: [] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]).toMatchObject({
      code: "invalid-config",
      path: ["deck", "input", "recordsAt"],
      details: { code: "records-at-format" },
    });
  });

  it("requires catalogRecords when the config has a catalog", () => {
    const result = buildFromRecords({ config: preference(), records: [] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatchObject({ code: "invalid-config", path: ["deck", "catalog"] });
  });
});

// ---------------------------------------------------------------------------------------------
// 3.6 / 3.7 assembly and report
// ---------------------------------------------------------------------------------------------

describe("buildFromRecords (Req 16, 17, 19)", () => {
  it("formats config issues with their path and schema code, one error per issue", () => {
    const config = classification({ select: { size: 5000, seed: 1 } }, RULES);
    const result = buildFromRecords({ config, records: [] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toContainEqual(
      expect.objectContaining({
        code: "invalid-config",
        path: ["deck", "select", "size"],
        message: expect.stringMatching(/^deck\.select\.size: /),
        details: { code: "too-big" },
      }),
    );
  });

  it("fails with invalid-template at the template path before any record is read", () => {
    const config = classification({}, RULES);
    const map = (config["deck"] as Json)["map"] as Json;
    map["title"] = { template: "{name} {oops" };
    const result = buildFromRecords({ config, records: records(card("a", "red")) });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatchObject({ code: "invalid-template", path: ["deck", "map", "title", "template"] });
  });

  it("fails with invalid-deck when a recommend result has an empty catalog", () => {
    const result = buildFromRecords({
      config: preference(),
      records: records({ code: "a", name: "A", level: 4 }),
      catalogRecords: [],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]).toMatchObject({ code: "invalid-deck", details: { code: "missing-catalog" } });
    }
  });

  it("succeeds with an empty deck and warnings when nothing survives", () => {
    const out = mustOk(buildFromRecords({ config: classification({}, RULES), records: [] }));
    expect(out.deck.cards).toEqual([]);
    expect(out.report.warnings.map((w) => w.code)).toEqual(["deck-size-outside-recommended", "shortfall"]);
  });

  it("serialises the parsed deck (defaults applied) and a canonical report with a trailing newline", () => {
    const out = mustOk(buildFromRecords({ config: classification({}, RULES), records: records(card("a", "red")) }));
    expect(out.deckJson.endsWith("}\n")).toBe(true);
    expect(JSON.parse(out.deckJson)).toMatchObject({
      schemaVersion: "0.1.0",
      id: "alpha",
      build: { seed: 7, size: 20 },
      cards: [{ id: "a", tags: [], traits: {}, meta: {}, expected: "yes" }],
    });
    expect(out.reportJson.endsWith("}\n")).toBe(true);
    expect(JSON.parse(out.reportJson)).toEqual(JSON.parse(JSON.stringify(out.report)));
  });

  it("reports the five warnings with counts, sorted by code", () => {
    const config = classification(
      {
        map: {
          id: "code",
          title: "name",
          category: "kind",
          tags: "labels",
          image: { src: "pic", alt: "alt" },
          source: { dataset: "alpha-set", idField: "code" },
        },
        select: { size: 20, seed: 1 },
      },
      { rules: [{ when: { field: "category", eq: "red" }, action: "yes" }], otherwise: "skip-card" },
    );
    const manyTags = Array.from({ length: 40 }, (_, i) => `t${i}`);
    const out = mustOk(
      buildFromRecords({
        config,
        records: records(
          ...Array.from({ length: 22 }, (_, i) =>
            card(`k${i}`, "red", i === 0 ? { pic: "p.png", labels: manyTags } : { pic: "p.png", alt: "" }),
          ),
        ),
      }),
    );
    // alt "" is blank text: missing, so every image lacks alt
    expect(out.report.warnings.map((w) => [w.code, w.count])).toEqual([
      ["image-without-alt", 22],
      ["tags-truncated", 1],
      ["unbalanced-answers", 1],
    ]);
    expect(out.report.deck.counts.selected).toBe(20);
  });
});
