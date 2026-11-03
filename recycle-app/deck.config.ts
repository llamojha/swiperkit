import { defineDeckConfig } from "@swiperkit/schema";

// Stage 1-2 of ADR 0002: map raw records to cards, then select the deck.
export default defineDeckConfig({
  id: "recycle",
  input: { path: "data/records.json", format: "json" },
  map: {
    id: "id",
    title: "item",
    explanation: "instructions",
    meta: { bin: "category" },
    source: { dataset: "toronto-waste-wizard", idField: "id" },
  },
  select: {
    filter: {
      all: [
        { field: "category", in: ["Blue Bin", "Green Bin", "Garbage Bin"] },
        { not: { field: "item", contains: "®" } },
      ],
    },
    balanceBy: "expected",
    size: 24,
    seed: 2026,
    dedupeBy: "title",
  },
});
