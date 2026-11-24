import { describe, expect, it } from "vitest";
import { parseAppConfig } from "@swiperkit/schema";
import type { CardMap } from "@swiperkit/schema";
import { buildFromRecords } from "../src/index.js";
import { compileCardMap, mapCard } from "../src/pipeline/map.js";
import { collect, makeApp } from "./helpers.js";

const MAP: CardMap = {
  id: "code",
  title: "name",
  meters: { yes: { alpha: "yes_alpha", beta: { const: -3 } }, no: { alpha: "no_alpha", beta: "no_beta" } },
  source: { dataset: "sample-set", idField: "code" },
};

function compiled() {
  const r = compileCardMap(MAP, ["deck", "map"]);
  if (!r.ok) throw new Error(r.error.map((e) => e.message).join("; "));
  return r.value;
}
const record = (extra: Record<string, unknown> = {}) => ({
  code: "a1",
  name: "Alpha",
  yes_alpha: 10,
  no_alpha: -10,
  no_beta: 0,
  ...extra,
});

describe("map.meters (Req 6.3)", () => {
  it("reads field paths and constants into card.meters", () => {
    const out = mapCard(compiled(), record());
    expect(out.ok && out.item.meters).toEqual({ yes: { alpha: 10, beta: -3 }, no: { alpha: -10, beta: 0 } });
  });

  it("keeps the amount 0 and writes -0 as 0", () => {
    const out = mapCard(compiled(), record({ yes_alpha: -0, no_beta: 0 }));
    expect(out.ok && Object.is(out.item.meters?.["yes"]?.["alpha"], 0)).toBe(true);
  });

  it.each([
    ["a blank cell", { yes_alpha: undefined }],
    ["a missing column", { no_beta: undefined }],
    ["a text value", { yes_alpha: "ten" }],
    ["a numeric string (the CSV reader makes numbers; the mapper never guesses)", { yes_alpha: "10" }],
    ["a fractional number", { yes_alpha: 1.5 }],
    ["an amount above 1000", { yes_alpha: 1001 }],
    ["an amount below -1000", { yes_alpha: -1001 }],
    ["null", { yes_alpha: null }],
  ])("drops the record with bad-meter-value for %s and names the field path", (_name, extra) => {
    const out = mapCard(compiled(), record(extra));
    expect(out).toMatchObject({ ok: false, reason: "bad-meter-value", sourceId: "a1" });
    expect(out.ok === false && out.path).toMatch(/^(yes_alpha|no_beta)$/);
  });

  it("accepts the limits -1000 and 1000", () => {
    expect(mapCard(compiled(), record({ yes_alpha: 1000, no_alpha: -1000 })).ok).toBe(true);
  });

  it("adds no meters field when the map has none", () => {
    const { meters: _m, ...plain } = MAP;
    const r = compileCardMap(plain, ["deck", "map"]);
    if (!r.ok) throw new Error("compile");
    const out = mapCard(r.value, record());
    expect(out.ok && "meters" in out.item).toBe(false);
  });
});

const CONFIG = {
  schemaVersion: "0.1.0",
  app: { id: "sample-app", name: "Sample", instruction: "Balance." },
  mode: "meters",
  deck: {
    id: "sample-deck",
    input: { path: "items.csv", format: "csv" },
    map: {
      id: "code",
      title: "name",
      meters: { yes: { alpha: "yes_alpha" }, no: { alpha: "no_alpha" } },
      source: { dataset: "sample-set", idField: "code" },
    },
    select: { size: 10, seed: 3 },
  },
  actions: [
    { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
    { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
  ],
  meters: { items: [{ id: "alpha", label: "Alpha" }] },
  order: { strategy: "sequential" },
  result: [{ strategy: "meter-summary" }],
  theme: { id: "sample-theme" },
};

async function build(csv: string) {
  const dir = makeApp({ "items.csv": csv });
  const records = (await collect({ path: "items.csv", format: "csv" }, dir)).map((item) => {
    if ("error" in item) throw new Error(item.error.message);
    return item;
  });
  const result = buildFromRecords({ config: CONFIG, records });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.value;
}

describe("a meters deck built from a CSV (Req 6.3, 6.5, 6.6, 12.7)", () => {
  const csv = ["code,name,yes_alpha,no_alpha", "a,Card A,15,-5", "b,Card B,\"-20\",0", "c,Card C,,5", "d,Card D,7,x", "e,Card E,8,-8"].join("\n") + "\n";

  it("reads numeric cells as numbers and drops blank and text cells with the new reason", async () => {
    const out = await build(csv);
    const deck = JSON.parse(out.deckJson) as { cards: { id: string; meters: unknown }[] };
    expect(deck.cards.map((c) => c.id).sort()).toEqual(["a", "b", "e"]);
    expect(deck.cards.find((c) => c.id === "b")?.meters).toEqual({ yes: { alpha: -20 }, no: { alpha: 0 } });
    const report = JSON.parse(out.reportJson) as { deck: { drops: Record<string, number>; samples: Record<string, { path?: string }[]> } };
    expect(report.deck.drops).toEqual({ "bad-meter-value": 2 });
    expect(report.deck.samples["bad-meter-value"]?.map((s) => s.path)).toEqual(["yes_alpha", "no_alpha"]);
  });

  it("drops every record when a mapped column is missing", async () => {
    const out = await build("code,name,yes_alpha\na,Card A,1\nb,Card B,2\n");
    expect(JSON.parse(out.deckJson)).toMatchObject({ cards: [] });
    expect((JSON.parse(out.reportJson) as { deck: { drops: unknown } }).deck.drops).toEqual({ "bad-meter-value": 2 });
  });

  it("builds the same bytes twice (invariant 9)", async () => {
    const [a, b] = [await build(csv), await build(csv)];
    expect(a.deckJson).toBe(b.deckJson);
    expect(a.reportJson).toBe(b.reportJson);
  });

  it("the built deck fits its config", async () => {
    const { checkDeckAgainstConfig, parseDeck } = await import("@swiperkit/schema");
    const out = await build(csv);
    const deck = parseDeck(JSON.parse(out.deckJson));
    const config = parseAppConfig(CONFIG);
    if (!deck.ok || !config.ok) throw new Error("parse");
    expect(checkDeckAgainstConfig(deck.value, config.value)).toEqual([]);
  });
});
