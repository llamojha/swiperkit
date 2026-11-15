import { defineDeckConfig } from "@swiperkit/schema";

// Stage 1-2 of ADR 0002: map raw records to cards, then select the deck.
export default defineDeckConfig({
  id: "launch-week",
  input: { path: "data/raw/sample.csv", format: "csv" },
  map: {
    id: "id",
    title: "request",
    explanation: "note",
    meters: {
      accept: { budget: "accept_budget", trust: "accept_trust", time: "accept_time" },
      deny: { budget: "deny_budget", trust: "deny_trust", time: "deny_time" },
    },
    lessons: { accept: "lesson_accept", deny: "lesson_deny" },
    source: { dataset: "launch-week-requests", idField: "id" },
  },
  select: { size: 24, seed: 2026 },
});
