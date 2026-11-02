import { defineDeckConfig } from "@swiperkit/schema";

// Stage 1-2 of ADR 0002: map prepared records to cards, then select the deck.
// Editorial weights (0..3 in data/records.json and data/destinations.json) are scaled to 0..1 here.
// A weight of 0 or a missing weight omits the trait from the card.
const traits = {
  adventure: { field: "weights.adventure", scale: [0, 3] as [number, number] },
  culture: { field: "weights.culture", scale: [0, 3] as [number, number] },
  food: { field: "weights.food", scale: [0, 3] as [number, number] },
  nature: { field: "weights.nature", scale: [0, 3] as [number, number] },
  nightlife: { field: "weights.nightlife", scale: [0, 3] as [number, number] },
  relaxation: { field: "weights.relaxation", scale: [0, 3] as [number, number] },
};

export default defineDeckConfig({
  id: "traveltaste",
  input: { path: "data/records.json", format: "json" },
  map: {
    id: "qid",
    title: "title",
    description: "line",
    traits,
    meta: {
      lead: "lead",
      short: "short",
      kicker: { template: "{country} · {kind}" },
      place: "place",
      art: "art",
    },
    source: { dataset: "wikidata", idField: "qid", url: "url" },
  },
  select: {
    filter: { field: "art", exists: true },
    balanceBy: "meta.lead",
    size: 24,
    seed: 1031,
    dedupeBy: "title",
  },
  catalog: {
    input: { path: "data/destinations.json", format: "json" },
    map: {
      id: "qid",
      title: "title",
      description: "why",
      traits,
      source: { dataset: "wikivoyage", idField: "qid", url: "url" },
    },
  },
});
