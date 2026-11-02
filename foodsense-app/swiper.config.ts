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
  // PLACEHOLDER (Curator, task 3.3): replace with the nutrition rules from design "Expected rules".
  expected: {
    rules: [
      { when: { field: "meta.kind", eq: "a" }, action: "sometimes" },
      { when: { field: "meta.kind", eq: "b" }, action: "everyday" },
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
