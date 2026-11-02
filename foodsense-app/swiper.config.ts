import { SCHEMA_VERSION, defineAppConfig } from "@swiperkit/schema";
import deck from "./deck.config";

// All behaviour lives here and in deck.config.ts. The app/ folder is a thin shell.
export default defineAppConfig({
  schemaVersion: SCHEMA_VERSION,
  app: {
    id: "foodsense",
    name: "FoodSense",
    instruction: "Sort each food. Get it right to grow your streak.",
    description: "A quick sorting game for kids and families about everyday and sometimes foods.",
  },
  deck,
  mode: "classification",
  actions: [
    { id: "sometimes", label: "Sometimes food", direction: "left", key: "ArrowLeft" },
    { id: "everyday", label: "Everyday food", direction: "right", key: "ArrowRight" },
  ],
  // Curator-owned (design Q3). Thresholds: UK front-of-pack "high" per 100 g
  // (DHSC 2016) plus Nutri-Score grades from Open Food Facts. First match wins.
  expected: {
    rules: [
      {
        when: {
          any: [
            { field: "meta.nutriscore", in: ["d", "e"] },
            { field: "meta.sugar", gt: 22.5 },
            { field: "meta.satfat", gt: 5 },
            { field: "meta.salt", gt: 1.5 },
          ],
        },
        action: "sometimes",
      },
      {
        when: {
          all: [
            { field: "meta.nutriscore", in: ["a", "b"] },
            { not: { field: "meta.sugar", gt: 12.5 } },
          ],
        },
        action: "everyday",
      },
    ],
    otherwise: "skip-card",
  },
  effects: {
    onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "category" }],
    onWrong: [{ streak: "reset" }, { review: true }, { tally: "category" }],
  },
  feedback: { timing: "inline" },
  order: { strategy: "balanced", by: "category" },
  result: [{ strategy: "score-summary" }, { strategy: "category-breakdown", by: "category" }],
  theme: { id: "foodsense", variants: [{ id: "haunted", label: "Haunted" }] },
});
