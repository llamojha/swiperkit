import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseAppConfig } from "@swiperkit/schema";
import type { Input } from "@swiperkit/schema";
import { buildFromRecords, readRecords } from "../src/index.js";
import type { BuildOutput, MalformedLine, SourceRecord } from "../src/index.js";

// Golden builds (Req 16.3, 17.2, 15.1). Set UPDATE_GOLDEN=1 to rewrite the committed expectations
// after an intended change, then review the diff of expected.deck.json / expected.report.json.

const FIXTURES = fileURLToPath(new URL("./fixtures/", import.meta.url));
const dirOf = (name: string): string => `${FIXTURES}${name}`;

async function read(input: Input, appDir: string): Promise<(SourceRecord | MalformedLine)[]> {
  const items: (SourceRecord | MalformedLine)[] = [];
  for await (const item of readRecords(input, appDir)) {
    if ("error" in item) throw new Error(`reader failed: ${item.error.message}`);
    items.push(item);
  }
  return items;
}

async function buildFixture(name: string): Promise<BuildOutput> {
  const appDir = dirOf(name);
  const config: unknown = JSON.parse(readFileSync(`${appDir}/config.json`, "utf8"));
  const parsed = parseAppConfig(config);
  if (!parsed.ok) throw new Error(`fixture config invalid: ${JSON.stringify(parsed.issues)}`);
  const { input, catalog } = parsed.value.deck;
  const result = buildFromRecords({
    config,
    records: await read(input, appDir),
    ...(catalog === undefined ? {} : { catalogRecords: await read(catalog.input, appDir) }),
  });
  if (!result.ok) throw new Error(`fixture build failed: ${JSON.stringify(result.errors)}`);
  return result.value;
}

function expectBytes(name: string, file: string, actual: string): void {
  const path = `${dirOf(name)}/${file}`;
  if (process.env["UPDATE_GOLDEN"] === "1") writeFileSync(path, actual);
  expect(actual).toBe(readFileSync(path, "utf8"));
}

describe.each(["alpha", "beta", "gamma"])("golden fixture %s", (name) => {
  it("builds to the committed deck.json and deck.report.json, byte for byte", async () => {
    const out = await buildFixture(name);
    expectBytes(name, "expected.deck.json", out.deckJson);
    expectBytes(name, "expected.report.json", out.reportJson);
  });

  it("builds the same bytes twice (Req 16.3)", async () => {
    const [a, b] = [await buildFixture(name), await buildFixture(name)];
    expect(a.deckJson).toBe(b.deckJson);
    expect(a.reportJson).toBe(b.reportJson);
  });

  it("writes no absolute path, host or clock value into either file (Req 16.4)", async () => {
    const out = await buildFixture(name);
    for (const text of [out.deckJson, out.reportJson]) {
      expect(text).not.toContain(FIXTURES);
      expect(text).not.toMatch(/\/Users\/|\/home\/|[A-Z]:\\|\d{4}-\d{2}-\d{2}T/);
    }
  });
});

describe("golden alpha: what the fixture proves", () => {
  it("accounts for every record and keeps rule hit counts", async () => {
    const { report } = await buildFixture("alpha");
    const { counts, drops } = report.deck;
    expect(counts.read).toBe(counts.filteredOut + counts.dropped + counts.candidates);
    expect(Object.keys(drops).sort()).toEqual([
      "duplicate",
      "duplicate-id",
      "invalid-card",
      "malformed-line",
      "missing-id",
      "missing-title",
      "no-rule-matched",
      "not-an-object",
    ]);
    expect(report.expected?.rules?.map((r) => r.matched).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(report.deck.samples["malformed-line"]).toEqual([{ index: 26, line: 28 }]); // blank line counted in `line`
  });
});

describe("golden beta: what the fixture proves", () => {
  it("builds a preference deck with a CSV catalog and no expected answers", async () => {
    const { deck, report } = await buildFixture("beta");
    expect(deck.cards.every((c) => c.expected === undefined)).toBe(true);
    expect(report.expected).toBeUndefined();
    expect(report.catalog?.input).toEqual({ path: "catalog.csv", format: "csv" });
    expect(report.catalog?.drops).toEqual({ "no-traits": 1 });
    expect(deck.catalog?.find((c) => c.id === "c03")?.description).toBe("Two lines\nin one cell"); // multi-line CSV cell
    expect(deck.cards.find((c) => c.id === "b04")?.traits["warm"]).toBe(1); // 12 clamps to the top of [0, 10]
    expect(deck.cards.find((c) => c.id === "b05")?.traits).not.toHaveProperty("warm"); // "n/a" is omitted
  });
});

describe("golden gamma: what the fixture proves", () => {
  it("builds all four trait forms and omits traits it cannot compute", async () => {
    const { deck, report } = await buildFixture("gamma");
    const traits = (id: string) => deck.cards.find((c) => c.id === id)?.traits;
    expect(traits("g02")).toEqual({ warm: 0.7, cool: 0.3, steady: 0.25, bright: 0.6, calm: 0.5 });
    expect(traits("g05")).toEqual({ steady: 0.5, calm: 0.5 }); // "7" is a string, not a number
    expect(traits("g06")).toEqual({ warm: 0.5, cool: 0.5, calm: 0.5 }); // null w2 omits the combined traits
    expect(traits("g09")).toEqual({ warm: 1, cool: 0, calm: 0.5 }); // overflowing sum and difference are omitted
    expect(deck.cards).toHaveLength(9); // an omitted trait never drops a card
    expect(report.catalog?.drops).toEqual({ "no-traits": 1 });
  });
});
