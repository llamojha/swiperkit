import { SCHEMA_VERSION, defineAppConfig } from "@swiperkit/schema";
import deck from "./deck.config";

// All behaviour lives here and in deck.config.ts. The app/ folder is a thin shell.
export default defineAppConfig({
  schemaVersion: SCHEMA_VERSION,
  app: { id: "traveltaste", name: "TravelTaste", instruction: "Sort each card left or right." },
  deck,
  mode: "classification",
  actions: [
    { id: "left-choice", label: "Left choice", direction: "left", key: "ArrowLeft" },
    { id: "right-choice", label: "Right choice", direction: "right", key: "ArrowRight" },
  ],
  expected: {
    rules: [
      { when: { field: "meta.kind", eq: "a" }, action: "left-choice" },
      { when: { field: "meta.kind", eq: "b" }, action: "right-choice" },
    ],
    otherwise: "skip-card",
  },
  effects: {
    onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "expected" }],
    onWrong: [{ streak: "reset" }, { review: true }, { tally: "expected" }],
  },
  order: { strategy: "shuffle" },
  result: [{ strategy: "score-summary" }, { strategy: "category-breakdown", by: "expected" }],
  theme: { id: "traveltaste", variants: [{ id: "haunted", label: "Haunted" }] },
});
