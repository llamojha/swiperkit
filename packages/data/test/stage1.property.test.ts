import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { evaluateRule as matches } from "@swiperkit/core";
import type { Rule } from "@swiperkit/schema";
import { arbRecord, arbRule } from "@swiperkit/schema/testing";
import { createCollector, SAMPLES_PER_REASON } from "../src/pipeline/collect.js";
import { compileCardMap, mapCard } from "../src/pipeline/map.js";
import type { MalformedLine, SourceRecord } from "../src/index.js";

// Field paths below come from the shared pool of `arbRecord`: a b c d meta.x meta.y deep.n.z list.0
const compiled = compileCardMap(
  {
    id: "a",
    title: "b",
    description: "c",
    category: "d",
    tags: "list",
    traits: { warm: { field: "deep.n.z", scale: [-5, 5] }, fixed: { const: 0.5 } },
    meta: { x: "meta.x", y: { template: "{meta.y}-{c}" } },
    source: { dataset: "sample-set", idField: "a" },
  },
  ["deck", "map"],
);
if (!compiled.ok) throw new Error("fixture map failed to compile");
const map = compiled.value;

const arbExtraFields = fc.dictionary(fc.string({ maxLength: 8 }).map((k) => `zz_${k}`), fc.anything(), { maxKeys: 4 });

/** An `arbRecord` with extra unmapped keys that must never reach a card. */
const arbRichRecord = fc
  .tuple(arbRecord(), arbExtraFields)
  .map(([record, extra]) => ({ ...extra, ...record }) as Record<string, unknown>);

/** Like `arbRichRecord`, but `a` (id) and `b` (title) are usually set, so most records become cards. */
const arbCardRecord = fc
  .tuple(arbRichRecord, fc.constantFrom("x", "y", "alpha", 3, 4, null), fc.constantFrom("T", "Title", 7, null))
  .map(([record, a, b]) => ({ ...record, ...(a === null ? {} : { a }), ...(b === null ? {} : { b }) }));

/** Anything a reader could yield: records, non-objects, and malformed lines. */
const arbItem: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 6, arbitrary: arbRichRecord },
  { weight: 2, arbitrary: fc.anything({ withNullPrototype: true }) },
  { weight: 1, arbitrary: fc.constant("malformed") },
);

function toItems(values: readonly unknown[]): (SourceRecord | MalformedLine)[] {
  return values.map((value, index) =>
    value === "malformed" ? { malformed: { index, line: index + 1 } } : { index, value },
  );
}

describe("filter is total and every record is accounted for", () => {
  it("never throws and keeps read = filteredOut + dropped + candidates", () => {
    fc.assert(
      fc.property(fc.option(arbRule({ maxDepth: 6 }), { nil: undefined }), fc.array(arbItem, { maxLength: 60 }), (filter, values) => {
        const collector = createCollector({ filter, map: (record) => mapCard(map, record) });
        for (const item of toItems(values)) collector.push(item);
        const { counts, drops, samples, candidates } = collector.finish();

        expect(counts.read).toBe(values.length);
        expect(counts.read).toBe(counts.filteredOut + counts.dropped + counts.candidates);
        expect(counts.candidates).toBe(candidates.length);
        expect(Object.values(drops).reduce((sum, n) => sum + n, 0)).toBe(counts.dropped);
        for (const list of Object.values(samples)) expect(list.length).toBeLessThanOrEqual(SAMPLES_PER_REASON);
        if (filter === undefined) expect(counts.filteredOut).toBe(0);
      }),
    );
  });

  it("never throws for arbitrary malformed rules", () => {
    fc.assert(
      fc.property(fc.anything({ withNullPrototype: true, withBigInt: true }), fc.array(arbItem, { maxLength: 20 }), (rule, values) => {
        const collector = createCollector({ filter: rule as Rule, map: (record) => mapCard(map, record) });
        for (const item of toItems(values)) collector.push(item);
        const { counts } = collector.finish();
        expect(counts.read).toBe(counts.filteredOut + counts.dropped + counts.candidates);
      }),
    );
  });

  it("filters out exactly the plain objects the rule rejects", () => {
    fc.assert(
      fc.property(arbRule(), fc.array(arbRecord(), { maxLength: 40 }), (rule, records) => {
        const collector = createCollector({ filter: rule, map: (record) => mapCard(map, record) });
        for (const item of toItems(records)) collector.push(item);
        const { counts } = collector.finish();
        const unmatched = records.filter((r) => !matches(rule, r)).length;
        expect(counts.filteredOut).toBe(unmatched);
      }),
    );
  });
});

/** Independent re-derivation of a text field, written from the requirements (Req 7.4, 7.5). */
function text(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() === "" ? undefined : value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function at(record: Record<string, unknown>, ...path: string[]): unknown {
  let current: unknown = record;
  for (const key of path) {
    if (typeof current !== "object" || current === null || !Object.hasOwn(current, key)) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

const ALLOWED_CARD_KEYS = ["category", "description", "id", "meta", "source", "tags", "title", "traits"];

describe("no record invents fields", () => {
  it("builds cards from declared fields only, each equal to the value re-derived from its record", () => {
    fc.assert(
      fc.property(fc.array(arbCardRecord, { maxLength: 40 }), (records) => {
        const collector = createCollector({ map: (record) => mapCard(map, record) });
        for (const item of toItems(records)) collector.push(item);
        const { candidates, counts } = collector.finish();

        for (const { index, item: card } of candidates) {
          const record = records[index] as Record<string, unknown>;
          expect(Object.keys(card).every((k) => ALLOWED_CARD_KEYS.includes(k))).toBe(true);

          expect(card.id).toBe(text(at(record, "a")));
          expect(card.title).toBe(text(at(record, "b")));
          expect(card.source).toEqual({ dataset: "sample-set", id: text(at(record, "a")) });
          expect(card.description).toBe(text(at(record, "c")));
          expect(card.category).toBe(text(at(record, "d")));

          const list = at(record, "list");
          const expectedTags = [...new Set((Array.isArray(list) ? list : []).map(text).filter((t) => t !== undefined))];
          expect(card.tags).toEqual(expectedTags);

          const z = at(record, "deep", "n", "z");
          const expectedTraits: Record<string, number> = { fixed: 0.5 };
          if (typeof z === "number") expectedTraits["warm"] = Math.round(((z + 5) / 10) * 10000) / 10000;
          expect(card.traits).toEqual(expectedTraits);

          const metaX = at(record, "meta", "x");
          const metaY = text(at(record, "meta", "y"));
          const metaC = text(at(record, "c"));
          const expectedMeta: Record<string, unknown> = {};
          const x = typeof metaX === "boolean" ? metaX : typeof metaX === "number" ? metaX : text(metaX);
          if (x !== undefined) expectedMeta["x"] = x;
          if (metaY !== undefined && metaC !== undefined) expectedMeta["y"] = `${metaY}-${metaC}`.trim();
          expect(card.meta).toEqual(expectedMeta);
        }
        expect(counts.candidates).toBe(candidates.length);
      }),
    );
  });

  it("is not vacuous: the generator produces both candidates and drops", () => {
    const outcomes = fc.sample(arbCardRecord, { numRuns: 300, seed: 7 }).map((r) => mapCard(map, r).ok);
    expect(outcomes.filter(Boolean).length).toBeGreaterThan(100);
    expect(outcomes.filter((ok) => !ok).length).toBeGreaterThan(20);
  });

  it("never copies an unmapped key into a card", () => {
    fc.assert(
      fc.property(arbRichRecord, (record) => {
        const outcome = mapCard(map, { ...record, a: "id-1", b: "Title" });
        expect(outcome.ok).toBe(true);
        if (outcome.ok) expect(JSON.stringify(outcome.item)).not.toContain("zz_");
      }),
    );
  });
});
