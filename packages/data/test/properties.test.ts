import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { resolveExpected, resolvePath } from "@swiperkit/core";
import type { AppConfig, Card, TraitSource, ValueSource } from "@swiperkit/schema";
import { arbAppConfig, arbRecord, arbRecordFor, arbRule } from "@swiperkit/schema/testing";
import { buildFromRecords } from "../src/index.js";
import { resolveTrait } from "../src/pipeline/values.js";
import type { BuildOutput, BuildResult, MalformedLine, SourceRecord } from "../src/index.js";

// The five properties of Requirement 20, over `buildFromRecords` with configs from `arbAppConfig`
// and records from `arbRecordFor(config)`: 0-300 records, both modes.

type Json = Record<string, unknown>;
type Item = SourceRecord | MalformedLine;

const MAX_RECORDS = 300;

const toItems = (values: readonly unknown[]): SourceRecord[] => values.map((value, index) => ({ index, value }));

/** A config with 0-300 deck records and, when it has a catalog, 0-300 catalog records. */
const arbCase = (configs: fc.Arbitrary<AppConfig> = arbAppConfig()) =>
  configs.chain((config) =>
    fc.record({
      config: fc.constant(config),
      records: arbRecordList(arbRecordFor(config)),
      catalogRecords:
        config.deck.catalog === undefined
          ? fc.constant<Json[] | undefined>(undefined)
          : arbRecordList(arbRecordFor(config, { section: "catalog" })),
    }),
  );

/** 0-300 records, short lists as often as long ones. */
function arbRecordList(record: fc.Arbitrary<Json>): fc.Arbitrary<Json[]> {
  return fc.oneof(
    fc.array(record, { maxLength: MAX_RECORDS }),
    fc.array(record, { minLength: 40, maxLength: MAX_RECORDS, size: "max" }),
  );
}

function build(config: unknown, records: readonly unknown[], catalogRecords?: readonly unknown[]): BuildResult {
  return buildFromRecords({
    config,
    records: toItems(records),
    ...(catalogRecords === undefined ? {} : { catalogRecords: toItems(catalogRecords) }),
  });
}

function mustOk(result: BuildResult): BuildOutput | undefined {
  return result.ok ? result.value : undefined;
}

/** A property that skips failed builds (for example an empty catalog under `recommend`) must still bite. */
function expectNotVacuous(stats: { runs: number; ok: number }, minShare: number): void {
  expect(stats.ok, `only ${stats.ok} of ${stats.runs} runs produced a deck`).toBeGreaterThanOrEqual(stats.runs * minShare);
}

function reverseKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).reverse().map(([k, v]) => [k, reverseKeys(v)]));
  }
  return value;
}

// Configs whose decks are mostly non-empty: no select filter, since the shared rule pool rarely
// matches a record's own fields. `arbAppConfig` already writes classification rules over fields its
// map writes (about half end in a catch-all) and `arbRecordFor` makes about half the records usable.
const arbBuildable: fc.Arbitrary<AppConfig> = arbAppConfig({ filterShare: 0 });

// ---------------------------------------------------------------------------------------------
// 3.9 deck build is deterministic (Req 20.1, 16.3, N4)
// ---------------------------------------------------------------------------------------------

describe("deck build is deterministic", () => {
  it("gives identical deckJson and reportJson for equal input, also with shuffled object key order", () => {
    const stats = { runs: 0, ok: 0 };
    fc.assert(
      fc.property(arbCase(fc.oneof(arbAppConfig(), arbBuildable)), ({ config, records, catalogRecords }) => {
        const first = build(config, records, catalogRecords);
        const second = build(config, records, catalogRecords);
        const reordered = build(reverseKeys(config), records.map(reverseKeys), catalogRecords?.map(reverseKeys));
        stats.runs += 1;
        if (first.ok) stats.ok += 1;
        for (const other of [second, reordered]) {
          expect(other.ok).toBe(first.ok);
          if (first.ok && other.ok) {
            expect(other.value.deckJson).toBe(first.value.deckJson);
            expect(other.value.reportJson).toBe(first.value.reportJson);
          } else if (!first.ok && !other.ok) {
            expect(other.errors).toEqual(first.errors);
          }
        }
      }),
    );
    expectNotVacuous(stats, 0.4);
  });
});

// ---------------------------------------------------------------------------------------------
// 3.10 balanced selection differs by at most one per group (Req 20.2, 14.4)
// ---------------------------------------------------------------------------------------------

/** The same config with `balanceBy` and `size` set. */
const arbBalancedConfig = arbBuildable.chain((config) =>
  fc
    .record({
      balanceBy: fc.constantFrom(...(config.mode === "classification" ? ["expected", "category"] : ["category"])),
      size: fc.integer({ min: 1, max: 60 }),
    })
    .map(({ balanceBy, size }) => {
      const copy = structuredClone(config);
      copy.deck.select = { ...copy.deck.select, balanceBy, size };
      return copy;
    }),
);

describe("balanced selection differs by at most one per group", () => {
  it("keeps non-exhausted groups within one of each other and selects min(size, candidates)", () => {
    const stats = { runs: 0, ok: 0, multi: 0 };
    fc.assert(
      fc.property(arbCase(arbBalancedConfig), ({ config, records, catalogRecords }) => {
        stats.runs += 1;
        const out = mustOk(build(config, records, catalogRecords));
        if (out === undefined) return;
        stats.ok += 1;
        const { size, balanceBy } = config.deck.select;
        const section = out.report.deck;
        const { candidates, selected } = section.counts;

        expect(out.deck.cards).toHaveLength(selected);
        expect(selected).toBe(Math.min(size, candidates));

        const groups = section.balance?.groups ?? [];
        expect(section.balance?.by).toBe(balanceBy);
        expect(groups.reduce((sum, g) => sum + g.available, 0)).toBe(candidates);
        expect(groups.reduce((sum, g) => sum + g.selected, 0)).toBe(selected);
        if (groups.length > 1) stats.multi += 1;

        // The report's counts match the cards actually written.
        const keyOf = (card: Card): string => (balanceBy === "expected" ? (card.expected ?? "") : (card.category ?? ""));
        for (const group of groups) {
          expect(out.deck.cards.filter((card) => keyOf(card) === group.key)).toHaveLength(group.selected);
        }

        const open = groups.filter((g) => g.selected < g.available).map((g) => g.selected);
        if (open.length > 0) {
          expect(Math.max(...open) - Math.min(...open)).toBeLessThanOrEqual(1);
          // A group that ran out holds at most one card more than the open groups' last full round
          // (it can take its final card in the round that stops at `size`).
          for (const g of groups.filter((x) => x.selected === x.available)) {
            expect(g.selected).toBeLessThanOrEqual(Math.min(...open) + 1);
          }
        }
      }),
    );
    expectNotVacuous(stats, 0.4);
    expect(stats.multi).toBeGreaterThan(10); // many runs balanced across several groups
  });
});

// ---------------------------------------------------------------------------------------------
// 3.11 cards no rule decides are dropped (Req 20.5, 12.1, 12.2)
// ---------------------------------------------------------------------------------------------

describe("cards no rule decides are dropped", () => {
  it("emits only cards whose expected equals resolveExpected, never null, and counts the undecided", () => {
    const stats = { runs: 0, ok: 0, cards: 0, undecided: 0 };
    fc.assert(
      fc.property(arbCase(arbBuildable.filter((c) => c.mode === "classification" && "rules" in c.expected)), ({ config, records, catalogRecords }) => {
        stats.runs += 1;
        const out = mustOk(build(config, records, catalogRecords));
        if (out === undefined || config.mode !== "classification") return;
        stats.ok += 1;
        const expectedConfig = config.expected;
        for (const card of out.deck.cards) {
          const decided = resolveExpected(expectedConfig, card);
          expect(decided).not.toBeNull();
          expect(card.expected).toBe(decided);
        }
        stats.cards += out.deck.cards.length;

        const undecided = out.report.deck.drops["no-rule-matched"] ?? 0;
        stats.undecided += undecided;
        expect(out.report.expected?.undecided).toBe(undecided);

        // Every mapped card was decided or dropped; decided ones are then candidates or duplicates.
        const matched = (out.report.expected?.rules ?? []).reduce((sum, r) => sum + r.matched, 0);
        const { candidates } = out.report.deck.counts;
        const duplicates = (out.report.deck.drops["duplicate-id"] ?? 0) + (out.report.deck.drops["duplicate"] ?? 0);
        expect(matched).toBe(candidates + duplicates);
      }),
    );
    expectNotVacuous(stats, 0.6);
    expect(stats.cards).toBeGreaterThan(0);
    expect(stats.undecided).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------------------------
// 3.12 no record invents fields (Req 20.3, 11.1, 11.4)
// ---------------------------------------------------------------------------------------------

const text = (value: unknown): string | undefined => {
  if (typeof value === "string") return value.trim() === "" ? undefined : value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
};

/** The raw value of a value source over a record, re-implemented here from the written rules (Req 7). */
function rawValue(source: ValueSource, record: unknown): unknown {
  if (typeof source === "string") return resolvePath(record, source);
  if ("const" in source) return source.const;
  let failed = false;
  const filled = source.template.replace(/\{\{|\}\}|\{([^{}]*)\}/g, (token, path: string | undefined) => {
    if (token === "{{") return "{";
    if (token === "}}") return "}";
    const t = text(resolvePath(record, path as string));
    if (t === undefined) failed = true;
    return t ?? "";
  });
  return failed ? undefined : filled;
}

const deriveText = (source: ValueSource | undefined, record: unknown): string | undefined =>
  source === undefined ? undefined : text(rawValue(source, record));

function deriveMeta(source: ValueSource, record: unknown): string | number | boolean | undefined {
  const value = rawValue(source, record);
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  return text(value);
}

function deriveTrait(source: TraitSource, record: unknown) {
  const round4 = (n: number) => (Math.round(n * 10000) / 10000 === 0 ? 0 : Math.round(n * 10000) / 10000);
  if ("const" in source) return round4(source.const);
  const read = (path: string) => {
    const v = resolvePath(record, path);
    return typeof v === "number" && Number.isFinite(v) ? v : undefined;
  };
  const values = ("field" in source ? [source.field] : source.fields).map(read);
  if (values.some((v) => v === undefined)) return undefined;
  const nums = values as number[];
  const v =
    "field" in source
      ? (nums[0] as number)
      : source.combine === "difference"
        ? (nums[0] as number) - (nums[1] as number)
        : nums.reduce((sum, n) => sum + n, 0) / nums.length;
  const [from, to] = source.scale;
  const w = (v - from) / (to - from);
  if (!Number.isFinite(v) || !Number.isFinite(w)) return undefined;
  return round4(Math.min(1, Math.max(0, w)));
}

function deriveTags(path: string | undefined, record: unknown): string[] {
  if (path === undefined) return [];
  const value = resolvePath(record, path);
  const list: unknown[] = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const tags: string[] = [];
  for (const entry of list) {
    const t = text(entry);
    if (t !== undefined && !tags.includes(t) && tags.length < 32) tags.push(t);
  }
  return tags;
}

describe("no record invents fields", () => {
  it("builds each card only from fields the map declares, each equal to the re-derived value", () => {
    const stats = { runs: 0, ok: 0, cards: 0 };
    fc.assert(
      fc.property(arbCase(arbBuildable), ({ config, records }) => {
        stats.runs += 1;
        const result = mustOk(build(config, records, config.deck.catalog === undefined ? undefined : [{ code: "k", name: "K" }]));
        if (result === undefined) return;
        stats.ok += 1;
        const map = config.deck.map;

        const verify = (card: Card, record: unknown): void => {
          const allowed = new Set(["id", "title", "source", "tags", "traits", "meta"]);
          const optional = {
            description: deriveText(map.description, record),
            explanation: deriveText(map.explanation, record),
            glyph: deriveText(map.glyph, record),
            category: deriveText(map.category, record),
          };
          for (const key of Object.keys(optional)) allowed.add(key);
          allowed.add("image");
          if (config.mode === "classification") allowed.add("expected");
          for (const key of Object.keys(card)) expect(allowed.has(key), `card invented "${key}"`).toBe(true);

          expect(card.id).toBe(deriveText(map.id, record));
          expect(card.title).toBe(deriveText(map.title, record));
          expect(card.source.id).toBe(deriveText(map.source.idField, record));
          expect(card.source.dataset).toBe(map.source.dataset);
          expect(card.source.url).toBe(deriveText(map.source.url, record));
          for (const [key, value] of Object.entries(optional)) {
            expect((card as Json)[key], `card.${key}`).toBe(value);
          }

          const image = map.image;
          if (image === undefined) {
            expect(card.image).toBeUndefined();
          } else {
            const full = typeof image === "object" && "src" in image;
            const src = deriveText(full ? image.src : (image as ValueSource), record);
            const decorative = !full || (typeof image.alt === "object" && "const" in image.alt && image.alt.const === "");
            const alt = decorative ? "" : deriveText(full ? image.alt : undefined, record);
            expect(card.image).toEqual(src === undefined || alt === undefined ? undefined : { src, alt });
          }

          expect(card.tags).toEqual(deriveTags(map.tags, record));
          const traits: Record<string, number> = {};
          for (const [id, source] of Object.entries(map.traits ?? {})) {
            const weight = deriveTrait(source, record);
            if (weight !== undefined) traits[id] = weight;
          }
          expect(card.traits).toEqual(traits);
          const meta: Record<string, string | number | boolean> = {};
          for (const [key, source] of Object.entries(map.meta ?? {})) {
            const value = deriveMeta(source, record);
            if (value !== undefined) meta[key] = value;
          }
          expect(card.meta).toEqual(meta);

          if (config.mode === "classification") {
            if ("from" in config.expected) expect(card.expected).toBe(deriveText(map.expected, record));
            else expect(config.actions.map((a) => a.id)).toContain(card.expected);
          } else {
            expect(card.expected).toBeUndefined();
          }
        };

        for (const card of result.deck.cards) {
          stats.cards += 1;
          // Ids repeat across records (drawn values collide), and a record with the same id and title can
          // be dropped for another reason first. The card must equal the re-derivation of some record
          // that carries its id and title; report the last mismatch when none does.
          const candidates = records.filter(
            (r) => deriveText(map.source.idField, r) === card.source.id && deriveText(map.title, r) === card.title,
          );
          expect(candidates.length, `card ${card.id} does not map back to a record`).toBeGreaterThan(0);
          let mismatch: unknown;
          if (!candidates.some((r) => { try { verify(card, r); return true; } catch (error) { mismatch = error; return false; } })) {
            throw mismatch;
          }
        }
      }),
    );
    expectNotVacuous(stats, 0.5);
    expect(stats.cards).toBeGreaterThan(50);
  });
});

// ---------------------------------------------------------------------------------------------
// 3.13 filter is total and every record is accounted for (Req 20.4, 10.4, 1.3)
// ---------------------------------------------------------------------------------------------

/** The config with `arbRule` filters on the deck and, when present, the catalog. */
const arbFilteredConfig = arbAppConfig().chain((config) =>
  fc.tuple(arbRule({ maxDepth: 6 }), arbRule({ maxDepth: 6 })).map(([deckFilter, catalogFilter]) => {
    const copy = structuredClone(config);
    copy.deck.select = { ...copy.deck.select, filter: deckFilter };
    if (copy.deck.catalog !== undefined) {
      copy.deck.catalog.select = { ...copy.deck.catalog.select, filter: catalogFilter };
    }
    return copy;
  }),
);

/** `arbRecordFor` records overlaid on the shared rule pool (so filters can match), mixed with anything. */
const arbMixedRecords = (config: AppConfig, section?: "catalog") =>
  fc.array(
    fc.oneof(
      { weight: 5, arbitrary: fc.tuple(arbRecord(), arbRecordFor(config, section === undefined ? {} : { section })).map(([a, b]) => ({ ...a, ...b })) },
      { weight: 2, arbitrary: fc.anything({ withNullPrototype: true }) },
      { weight: 1, arbitrary: fc.constant("malformed") },
    ),
    { maxLength: MAX_RECORDS, size: "max" },
  );

function toMixedItems(values: readonly unknown[]): Item[] {
  return values.map((value, index) => (value === "malformed" ? { malformed: { index, line: index + 1 } } : { index, value }));
}

describe("filter is total and every record is accounted for", () => {
  it("never throws and keeps read = filteredOut + dropped + candidates for deck and catalog", () => {
    const stats = { runs: 0, ok: 0, filtered: 0 };
    fc.assert(
      fc.property(
        arbFilteredConfig.chain((config) =>
          fc.record({
            config: fc.constant(config),
            records: arbMixedRecords(config),
            catalogRecords:
              config.deck.catalog === undefined ? fc.constant<unknown[] | undefined>(undefined) : arbMixedRecords(config, "catalog"),
          }),
        ),
        ({ config, records, catalogRecords }) => {
          stats.runs += 1;
          const result = buildFromRecords({
            config,
            records: toMixedItems(records),
            ...(catalogRecords === undefined ? {} : { catalogRecords: toMixedItems(catalogRecords) }),
          });
          const out = mustOk(result);
          if (out === undefined) return;
          stats.ok += 1;
          const sections = [
            [out.report.deck, records.length],
            ...(out.report.catalog === undefined ? [] : [[out.report.catalog, catalogRecords?.length ?? 0] as const]),
          ] as const;
          for (const [section, pushed] of sections) {
            const { read, filteredOut, dropped, candidates } = section.counts;
            expect(read).toBe(pushed);
            expect(read).toBe(filteredOut + dropped + candidates);
            expect(dropped).toBe(Object.values(section.drops).reduce((a, b) => a + b, 0));
            stats.filtered += filteredOut;
          }
        },
      ),
    );
    expectNotVacuous(stats, 0.3);
    expect(stats.filtered).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------------------------
// Trait sources (Req 20.6-20.8, 8.8)
// ---------------------------------------------------------------------------------------------

/** A config, one of its trait sources and a record: config-aware records mixed with `fc.anything()`. */
const arbSourceAndRecord = arbAppConfig().chain((config) => {
  const sources = [
    ...Object.values(config.deck.map.traits ?? {}),
    ...Object.values(config.deck.catalog?.map.traits ?? {}),
  ];
  return fc.record({
    sources: fc.constant(sources),
    record: fc.oneof(
      { weight: 3, arbitrary: arbRecordFor(config) },
      { weight: 1, arbitrary: fc.anything() },
      { weight: 1, arbitrary: fc.dictionary(fc.constantFrom("code", "w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8"), fc.oneof(fc.double(), fc.constantFrom(Number.MAX_VALUE, -Number.MAX_VALUE, "3", null))) },
    ),
  });
});

describe("trait weight is in range or omitted, never throws", () => {
  it("holds for every form over config-aware and arbitrary records", () => {
    let seen = 0;
    let omitted = 0;
    fc.assert(
      fc.property(arbSourceAndRecord, ({ sources, record }) => {
        for (const source of sources) {
          const w = resolveTrait(source, record);
          seen += 1;
          if (w === undefined) omitted += 1;
          else {
            expect(Number.isFinite(w)).toBe(true);
            expect(w).toBeGreaterThanOrEqual(0);
            expect(w).toBeLessThanOrEqual(1);
            expect(Object.is(w, -0)).toBe(false);
          }
          expect(w).toEqual(deriveTrait(source, record));
        }
      }),
    );
    expect(seen).toBeGreaterThan(0);
    expect(omitted).toBeGreaterThan(0);
  });

  it("keeps every emitted card and catalog weight in [0, 1] through buildFromRecords", () => {
    fc.assert(
      fc.property(arbCase(arbBuildable), ({ config, records, catalogRecords }) => {
        const out = mustOk(build(config, records, catalogRecords));
        if (out === undefined) return;
        for (const item of [...out.deck.cards, ...(out.deck.catalog ?? [])]) {
          for (const w of Object.values(item.traits)) {
            expect(w).toBeGreaterThanOrEqual(0);
            expect(w).toBeLessThanOrEqual(1);
          }
        }
      }),
    );
  });
});

describe("reversed scale is the complement", () => {
  it("gives 1 - w within 0.0001 after rounding, and is omitted together with the forward scale", () => {
    let compared = 0;
    fc.assert(
      fc.property(arbSourceAndRecord, ({ sources, record }) => {
        for (const source of sources) {
          if ("const" in source) continue;
          const reversed: TraitSource = { ...source, scale: [source.scale[1], source.scale[0]] } as TraitSource;
          const w = resolveTrait(source, record);
          const r = resolveTrait(reversed, record);
          expect(w === undefined).toBe(r === undefined);
          if (w !== undefined && r !== undefined) {
            compared += 1;
            expect(Math.abs(w + r - 1)).toBeLessThanOrEqual(0.0001 + 1e-12);
          }
        }
      }),
    );
    expect(compared).toBeGreaterThan(0);
  });
});

describe("trait evaluation is deterministic", () => {
  it("returns identical results for the same record, a deep copy and a key-reversed copy", () => {
    fc.assert(
      fc.property(arbSourceAndRecord, ({ sources, record }) => {
        const copies = [record, structuredClone(record), reverseKeys(record)];
        for (const source of sources) {
          const first = resolveTrait(source, record);
          for (const copy of [...copies, record]) expect(Object.is(resolveTrait(source, copy), first)).toBe(true);
        }
      }),
    );
  });
});
