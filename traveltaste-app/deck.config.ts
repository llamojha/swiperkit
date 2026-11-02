import { defineDeckConfig } from "@swiperkit/schema";

// Stage 1-2 of ADR 0002: map raw records to cards, then select the deck.
export default defineDeckConfig({
  id: "traveltaste",
  input: { path: "data/raw/sample.json", format: "json" },
  map: {
    id: "id",
    title: "name",
    description: "note",
    meta: { kind: "kind" },
    source: { dataset: "placeholder-sample", idField: "id" },
  },
  select: { balanceBy: "expected", size: 20, seed: 2026 },
});
