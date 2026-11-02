import { defineDeckConfig } from "@swiperkit/schema";

// Stage 1-2 of ADR 0002: map raw records to cards, then select the deck.
export default defineDeckConfig({
  id: "traveltaste",
  input: { path: "data/raw/sample.json", format: "json" },
  map: {
    id: "id",
    title: "name",
    description: "note",
    traits: { adventure: { const: 1 } },
    meta: { kind: "kind" },
    source: { dataset: "placeholder-sample", idField: "id" },
  },
  select: { size: 20, seed: 2026 },
  // PLACEHOLDER (Curator, tasks 3.1 and 3.3): preference mode needs a catalog for `recommend`.
  catalog: {
    input: { path: "data/raw/sample.json", format: "json" },
    map: {
      id: "id",
      title: "name",
      description: "note",
      traits: { adventure: { const: 1 } },
      source: { dataset: "placeholder-sample", idField: "id" },
    },
  },
});
