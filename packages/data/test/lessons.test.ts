// map.lessons: the lesson line of each action goes onto the card (Req 6.4, 6.5, 12.7).
import { describe, expect, it } from "vitest";
import { parseAppConfig } from "@swiperkit/schema";
import { buildFromRecords } from "../src/index.js";
import { compileCardMap, mapCard } from "../src/pipeline/map.js";
import { collect, makeApp } from "./helpers.js";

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
      explanation: "note",
      meters: { yes: { alpha: "yes_alpha" }, no: { alpha: "no_alpha" } },
      lessons: { yes: "lesson_yes", no: { template: "{lesson_no}" } },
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
  result: [{ strategy: "meter-summary" }, { strategy: "lessons" }],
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

// the worked example shape: the last card has no `no` line, so that action has no entry
const csv =
  [
    "code,name,yes_alpha,no_alpha,lesson_yes,lesson_no,note",
    "a,Card A,5,-5,Yes line A.,No line A.,Note A.",
    "b,Card B,5,-5,Yes line B.,,Note B.",
    "c,Card C,5,-5,,,Note C.",
  ].join("\n") + "\n";

describe("a meters deck with lessons built from a CSV", () => {
  it("writes a line per non-empty cell; an empty cell leaves the action without one and keeps the card", async () => {
    const out = await build(csv);
    const deck = JSON.parse(out.deckJson) as { cards: { id: string; explanation?: string; lessons?: unknown }[] };
    expect(deck.cards.map((c) => [c.id, c.lessons])).toEqual([
      ["a", { yes: "Yes line A.", no: "No line A." }],
      ["b", { yes: "Yes line B." }],
      ["c", undefined],
    ]);
    expect(deck.cards[2]?.explanation).toBe("Note C.");
  });

  it("builds the same bytes twice (invariant 9)", async () => {
    const [a, b] = [await build(csv), await build(csv)];
    expect(a.deckJson).toBe(b.deckJson);
  });

  it("the built deck fits its config", async () => {
    const { checkDeckAgainstConfig, parseDeck } = await import("@swiperkit/schema");
    const out = await build(csv);
    const deck = parseDeck(JSON.parse(out.deckJson));
    const config = parseAppConfig(CONFIG);
    if (!deck.ok || !config.ok) throw new Error("parse");
    expect(checkDeckAgainstConfig(deck.value, config.value)).toEqual([]);
  });

  it("drops a card whose line is over 300 characters as invalid-card, naming the path", async () => {
    const out = await build(csv + `d,Card D,5,-5,${"x".repeat(301)},,Note D.\n`);
    const report = JSON.parse(out.reportJson) as { deck: { drops: Record<string, number>; samples: Record<string, { path?: string }[]> } };
    expect(report.deck.drops).toEqual({ "invalid-card": 1 });
    expect(report.deck.samples["invalid-card"]?.[0]?.path).toBe("lessons.yes");
    expect((JSON.parse(out.deckJson) as { cards: unknown[] }).cards).toHaveLength(3);
  });

  it("adds no lessons field when the map has none", () => {
    const compiled = compileCardMap({ id: "code", title: "name", source: { dataset: "sample-set", idField: "code" } }, ["deck", "map"]);
    if (!compiled.ok) throw new Error("compile");
    const out = mapCard(compiled.value, { code: "a", name: "A" });
    expect(out.ok && "lessons" in out.item).toBe(false);
  });
});
