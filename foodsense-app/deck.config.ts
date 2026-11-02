import { defineDeckConfig } from "@swiperkit/schema";

// Stage 1-2 of ADR 0002: map the joined records (raw Open Food Facts subset + overlay)
// to cards, then select the deck. Product names and brands never reach a card.
export default defineDeckConfig({
  id: "foodsense",
  input: { path: "data/records.json", format: "json" },
  map: {
    id: "code",
    title: "name",
    description: "facts",
    explanation: "explanation",
    category: "topic",
    meta: {
      art: "art",
      nutriscore: "nutriscore_grade",
      sugar: "nutriments.sugars_100g",
      satfat: "nutriments.saturated-fat_100g",
      salt: "nutriments.salt_100g",
    },
    source: { dataset: "open-food-facts", idField: "code", url: "url" },
  },
  select: {
    filter: {
      all: [
        { field: "nutriscore_grade", in: ["a", "b", "c", "d", "e"] },
        { field: "explanation", exists: true },
        { field: "art", exists: true },
      ],
    },
    balanceBy: "expected",
    size: 20,
    seed: 2026,
    dedupeBy: "title",
  },
});
