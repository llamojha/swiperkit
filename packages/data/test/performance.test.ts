import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildDeck } from "../src/index.js";
import { makeDir } from "./helpers.js";

// N2: a 100 000-line NDJSON input builds in under 30 s. The file is generated here, in a temp
// directory that is removed after the run, and is never committed.
const LINES = 100_000;
const BOUND_MS = 30_000;

const config = {
  schemaVersion: "0.1.0",
  app: { id: "bench-app", name: "Bench", instruction: "Pick the matching answer." },
  mode: "classification",
  deck: {
    id: "bench",
    input: { path: "big.jsonl", format: "jsonl" },
    map: {
      id: "code",
      title: "name",
      description: "note",
      category: "kind",
      tags: "labels",
      meta: { rank: "rank" },
      source: { dataset: "bench-set", idField: "code" },
    },
    select: { filter: { field: "active", eq: true }, balanceBy: "expected", dedupeBy: "title", size: 24, seed: 7 },
  },
  actions: [
    { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
    { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
  ],
  expected: {
    rules: [
      { when: { field: "category", eq: "red" }, action: "yes" },
      { when: { field: "category", eq: "green" }, action: "no" },
    ],
    otherwise: "skip-card",
  },
  effects: { onCorrect: [{ score: 1 }], onWrong: [{ streak: "reset" }] },
  order: { strategy: "sequential" },
  result: [{ strategy: "score-summary" }],
  theme: { id: "bench-theme" },
};

describe("deck build performance (N2)", () => {
  it(`builds a ${LINES}-line NDJSON input in under ${BOUND_MS / 1000} s`, async () => {
    const kinds = ["red", "green", "blue"];
    const lines: string[] = [];
    for (let i = 0; i < LINES; i++) {
      const code = `r${String(i).padStart(6, "0")}`;
      lines.push(
        JSON.stringify({
          code,
          name: `Record ${code}`,
          kind: kinds[i % kinds.length],
          rank: i % 11,
          labels: [`t${i % 7}`, "common"],
          note: `Note for ${code}`,
          active: i % 10 !== 0,
        }),
      );
    }
    const appDir = makeDir();
    writeFileSync(join(appDir, "big.jsonl"), `${lines.join("\n")}\n`);

    const start = performance.now();
    const result = await buildDeck({ config, appDir });
    const elapsed = performance.now() - start;

    expect(result.ok, JSON.stringify(result.ok ? [] : result.errors)).toBe(true);
    if (!result.ok) return;
    expect(result.value.report.deck.counts.read).toBe(LINES);
    expect(result.value.deck.cards).toHaveLength(24);
    expect(elapsed).toBeLessThan(BOUND_MS);
  }, 120_000);
});
