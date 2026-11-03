import { SCHEMA_VERSION, defineAppConfig } from "@swiperkit/schema";
import deck from "./deck.config";

// All behaviour lives here and in deck.config.ts. The app/ folder is a thin shell.

/** One name per trait (design "Archetypes"). */
const ARCHETYPES = {
  adventure: "The Trailblazer",
  culture: "The Storyteller",
  food: "The Taste Hunter",
  nature: "The Wanderer",
  nightlife: "The Night Owl",
  relaxation: "The Slow Traveller",
};

/** All 15 pairs, `a+b` with `a` declared before `b`. A near-tie always gets a blend name. */
const BLENDS = {
  "adventure+culture": "The Pathfinder",
  "adventure+food": "The Street Food Scout",
  "adventure+nature": "The Explorer",
  "adventure+nightlife": "The Thrill Seeker",
  "adventure+relaxation": "The Hike and Soak Traveller",
  "culture+food": "The Connoisseur",
  "culture+nature": "The Pilgrim",
  "culture+nightlife": "The City Hopper",
  "culture+relaxation": "The Quiet Scholar",
  "food+nature": "The Forager",
  "food+nightlife": "The Night Market Regular",
  "food+relaxation": "The Slow Foodie",
  "nature+nightlife": "The Stargazer",
  "nature+relaxation": "The Retreat Seeker",
  "nightlife+relaxation": "The Late Riser",
};

/**
 * Words the player reads. `result.*` keys are read by slots/Results.tsx; the rest are swiper-ui keys.
 * The results heading stays "Results" (swiper-ui) and is visually hidden; the visible eyebrow is `result.eyebrow`.
 */
const COPY = {
  prompt: "Would you go?",
  "hint.first": "Each trait starts at 50%. Love a place to raise its traits.",
  "action.pass.sub": "skip it",
  "action.love.sub": "more like this",
  "stats.label": "Your travel traits. 50 percent is neutral.",
  "stat.trait.sentence": "{label}: {percent} percent. 50 percent is neutral.",
  "stat.trait.unseen.sentence": "{label}: not seen yet",

  "results.announce": "Results. Your travel style is {archetype}.",
  "results.restart": "Start again",
  "result.eyebrow": "Your travel style",
  "result.places": "Places you may enjoy",
  "result.traits": "Your travel traits",
  "result.share": "My travel style",
  "result.shareTitle": "Share card",
  "result.shareNote": "A preview of the picture you could share. Saving it as an image is not part of this version.",
  "result.traitsNote": "Each starts at 50%, which is neutral. Loved places raise it, passed places lower it.",
  "result.matchNote": "Match is the average of your scores for the traits a place is known for.",
  "result.weightsNote": "How much each place says about a trait is our own judgement.",
  "result.lead": "You lean most towards {top} and {second}.",
  "result.fallback": "No trait rose above neutral, so none stood out. Try again and love a few places.",
  "result.unseen": "not seen yet",
  "result.match": "{percent}% match",
  "result.try": "Try {place}",
  "result.brand": "TravelTaste",
  "result.posterName":
    "Share card preview: {type}. Top traits: {t1} {p1} percent, {t2} {p2} percent, {t3} {p3} percent. Try next: {place}, {match} percent match.",

  "state.loading.title": "Packing your destinations…",
  "state.loading.body": "One moment while we lay out the map.",
  "state.empty.title": "No destinations yet",
  "state.empty.body": "This deck has no places to swipe. Choose another experience.",
  "state.error.title": "We lost the signal",
  "state.error.body": "The destinations could not be loaded. Check your connection and try again.",
  "state.resume.title": "Pick up where you left off",
  "state.resume.body":
    "You have been through {answered} of {total} places. Continue your journey or start again?",

  "variants.haunted.prompt": "Would you haunt it?",
  "variants.haunted.action.pass.sub": "let it haunt someone else",
  "variants.haunted.action.love.sub": "sign me up",
  "variants.haunted.result.eyebrow": "Phantom traveller",
  "variants.haunted.result.places": "Haunts you may enjoy",
  "variants.haunted.result.share": "My phantom travel style",
};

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
  result: [
    { strategy: "trait-profile", archetypes: ARCHETYPES, blends: BLENDS, blendGap: 0.1, fallback: "The Open Mind" },
    { strategy: "recommend", topN: 3 },
  ],
  theme: { id: "traveltaste", variants: [{ id: "haunted", label: "Haunted" }] },
  copy: COPY,
});
