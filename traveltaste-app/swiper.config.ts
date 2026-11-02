import { SCHEMA_VERSION, defineAppConfig } from "@swiperkit/schema";
import deck from "./deck.config";

// All behaviour lives here and in deck.config.ts. The app/ folder is a thin shell.
// Base only (task 3.2). Task 5.1 adds the 15 blends, the Haunted copy and the final result wiring.
export default defineAppConfig({
  schemaVersion: SCHEMA_VERSION,
  app: {
    id: "traveltaste",
    name: "TravelTaste",
    instruction: "Each trait starts at 50%. Love a place to raise its traits.",
    description: "Swipe places and experiences to find your travel style.",
  },
  deck,
  mode: "preference",
  traits: {
    prior: 1,
    items: [
      { id: "adventure", label: "Adventure", description: "You like challenge, effort and the outdoors." },
      { id: "culture", label: "Culture", description: "You like history, museums and local stories." },
      { id: "food", label: "Food", description: "You travel to eat, taste and cook." },
      { id: "nature", label: "Nature", description: "You look for quiet landscapes and fresh air." },
      { id: "nightlife", label: "Nightlife", description: "You enjoy bars, music and late evenings." },
      { id: "relaxation", label: "Relaxation", description: "You want slow days and real rest." },
    ],
  },
  actions: [
    { id: "pass", label: "Not for me", direction: "left", key: "ArrowLeft" },
    { id: "love", label: "Love it", direction: "right", key: "ArrowRight" },
  ],
  effects: {
    love: [{ traits: 1 }],
    pass: [{ traits: -0.5 }],
  },
  feedback: { timing: "inline" },
  order: { strategy: "adaptive" },
  // The schema requires a result; the six single archetypes keep it valid until task 5.1 adds the blends.
  result: [
    {
      strategy: "trait-profile",
      archetypes: {
        adventure: "The Trailblazer",
        culture: "The Storyteller",
        food: "The Taste Hunter",
        nature: "The Wanderer",
        nightlife: "The Night Owl",
        relaxation: "The Slow Traveller",
      },
      blendGap: 0.1,
      fallback: "The Open Mind",
    },
    { strategy: "recommend", topN: 3 },
  ],
  theme: { id: "traveltaste", variants: [{ id: "haunted", label: "Haunted" }] },
});
