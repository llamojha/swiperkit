import { describe, expect, it } from "vitest";
import type { Rule } from "@swiperkit/schema";
import { createCollector, SAMPLES_PER_REASON } from "../src/pipeline/collect.js";
import { compileCardMap, mapCard } from "../src/pipeline/map.js";
import type { MalformedLine, SourceRecord } from "../src/index.js";

const compiled = compileCardMap(
  {
    id: "code",
    title: "name",
    image: { src: "pic", alt: "alt" },
    tags: "tags",
    source: { dataset: "sample-set", idField: "code" },
  },
  ["deck", "map"],
);
if (!compiled.ok) throw new Error("fixture map failed to compile");
const map = compiled.value;

function run(items: (SourceRecord | MalformedLine)[], filter?: Rule) {
  const collector = createCollector({ filter, map: (record) => mapCard(map, record) });
  for (const item of items) collector.push(item);
  return collector.finish();
}

const rec = (index: number, value: unknown, line?: number): SourceRecord =>
  line === undefined ? { index, value } : { index, line, value };

describe("collector outcomes (Req 9.1, 9.5, 10)", () => {
  it("keeps valid records as candidates in record order", () => {
    const result = run([rec(0, { code: "a", name: "A" }), rec(1, { code: "b", name: "B" })]);
    expect(result.counts).toEqual({ read: 2, filteredOut: 0, dropped: 0, candidates: 2 });
    expect(result.candidates.map((c) => [c.index, c.item.id])).toEqual([
      [0, "a"],
      [1, "b"],
    ]);
    expect(result.drops).toEqual({});
  });

  it("drops non-objects as not-an-object, with line when known", () => {
    const result = run([rec(0, null, 1), rec(1, [1], 2), rec(2, "s", 3), rec(3, 4, 4), rec(4, true, 5)]);
    expect(result.counts).toEqual({ read: 5, filteredOut: 0, dropped: 5, candidates: 0 });
    expect(result.drops).toEqual({ "not-an-object": 5 });
    expect(result.samples["not-an-object"]).toEqual([
      { index: 0, line: 1 },
      { index: 1, line: 2 },
      { index: 2, line: 3 },
      { index: 3, line: 4 },
      { index: 4, line: 5 },
    ]);
  });

  it("drops malformed jsonl lines as malformed-line", () => {
    const result = run([{ malformed: { index: 0, line: 3 } }, rec(1, { code: "a", name: "A" }, 4)]);
    expect(result.counts).toEqual({ read: 2, filteredOut: 0, dropped: 1, candidates: 1 });
    expect(result.drops).toEqual({ "malformed-line": 1 });
    expect(result.samples["malformed-line"]).toEqual([{ index: 0, line: 3 }]);
  });

  it("counts mapper drops by reason with index, sourceId and issue path", () => {
    const result = run([
      rec(0, { name: "A" }),
      rec(1, { code: "b" }),
      rec(2, { code: "bad id!", name: "C" }),
      rec(3, { code: "d", name: "D" }),
    ]);
    expect(result.counts).toEqual({ read: 4, filteredOut: 0, dropped: 3, candidates: 1 });
    expect(result.drops).toEqual({ "missing-id": 1, "missing-title": 1, "invalid-card": 1 });
    expect(result.samples["missing-title"]).toEqual([{ index: 1, sourceId: "b" }]);
    expect(result.samples["invalid-card"]).toEqual([{ index: 2, sourceId: "bad id!", path: "id" }]);
  });

  it("keeps at most 5 samples per reason but counts them all", () => {
    const items = Array.from({ length: 9 }, (_, i) => rec(i, { code: `c${i}` }));
    const result = run(items);
    expect(result.drops["missing-title"]).toBe(9);
    expect(result.samples["missing-title"]).toHaveLength(SAMPLES_PER_REASON);
    expect(result.samples["missing-title"]?.map((s) => s.index)).toEqual([0, 1, 2, 3, 4]);
  });

  it("counts mapper warnings for records that became candidates", () => {
    const result = run([
      rec(0, { code: "a", name: "A", pic: "p.png" }),
      rec(1, { code: "b", name: "B", pic: "p.png", tags: Array.from({ length: 40 }, (_, i) => `t${i}`) }),
      rec(2, { code: "c", name: "C" }),
    ]);
    expect(result.warnings).toEqual({ "image-without-alt": 2, "tags-truncated": 1 });
  });
});

describe("filter reads the raw record (Req 10.1-10.3)", () => {
  const filter: Rule = { all: [{ field: "lang", eq: "en" }, { field: "deep.keep", exists: true }] };

  it("counts records the filter rejects as filtered out, not dropped", () => {
    const result = run(
      [
        rec(0, { code: "a", name: "A", lang: "en", deep: { keep: 1 } }),
        rec(1, { code: "b", name: "B", lang: "fr", deep: { keep: 1 } }),
        rec(2, { code: "c", name: "C", lang: "en" }),
      ],
      filter,
    );
    expect(result.counts).toEqual({ read: 3, filteredOut: 2, dropped: 0, candidates: 1 });
    expect(result.drops).toEqual({});
    expect(result.candidates.map((c) => c.item.id)).toEqual(["a"]);
  });

  it("filters on a field the card never shows", () => {
    // `lang` is not mapped to any card field: the filter can only be reading the raw record.
    const result = run([rec(0, { code: "a", name: "A", lang: "en" })], { field: "lang", eq: "en" });
    expect(result.candidates).toHaveLength(1);
    expect(Object.keys(result.candidates[0]?.item ?? {})).not.toContain("lang");
  });

  it("filters before mapping, so a filtered record that would not map is not a drop", () => {
    const result = run([rec(0, { lang: "fr" })], { field: "lang", eq: "en" });
    expect(result.counts).toEqual({ read: 1, filteredOut: 1, dropped: 0, candidates: 0 });
  });

  it("checks not-an-object before the filter", () => {
    const result = run([rec(0, "text")], { not: { field: "x", exists: true } });
    expect(result.counts).toEqual({ read: 1, filteredOut: 0, dropped: 1, candidates: 0 });
  });

  it("passes every record when no filter is set", () => {
    const result = run([rec(0, { code: "a", name: "A" })]);
    expect(result.counts.filteredOut).toBe(0);
  });

  it("treats a malformed rule as no match instead of throwing", () => {
    const result = run([rec(0, { code: "a", name: "A" })], { bogus: 1 } as unknown as Rule);
    expect(result.counts).toEqual({ read: 1, filteredOut: 1, dropped: 0, candidates: 0 });
  });

  it("treats a missing field as no match, and `not` of it as a match", () => {
    const records = [rec(0, { code: "a", name: "A" })];
    expect(run(records, { field: "gone", eq: "x" }).counts.filteredOut).toBe(1);
    expect(run(records, { not: { field: "gone", eq: "x" } }).counts.candidates).toBe(1);
  });
});

describe("accounting (Req 10.4)", () => {
  it("holds read = filteredOut + dropped + candidates for a mixed input", () => {
    const result = run(
      [
        rec(0, { code: "a", name: "A", lang: "en" }),
        rec(1, { code: "b", name: "B", lang: "fr" }),
        rec(2, null),
        { malformed: { index: 3, line: 4 } },
        rec(4, { name: "x", lang: "en" }),
        rec(5, { code: "e", name: "E", lang: "en" }),
      ],
      { field: "lang", eq: "en" },
    );
    const { read, filteredOut, dropped, candidates } = result.counts;
    expect(read).toBe(6);
    expect(read).toBe(filteredOut + dropped + candidates);
    expect(Object.values(result.drops).reduce((a, b) => a + b, 0)).toBe(dropped);
    expect(result.candidates).toHaveLength(candidates);
  });

  it("returns an empty result with zero counts for no input", () => {
    expect(run([]).counts).toEqual({ read: 0, filteredOut: 0, dropped: 0, candidates: 0 });
  });
});
