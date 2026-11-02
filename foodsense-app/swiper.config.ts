import { SCHEMA_VERSION, defineAppConfig } from "@swiperkit/schema";
import deck from "./deck.config";

/**
 * Words the player reads, on swiper-ui's copy keys (swiper-ui design "Copy keys"). The answers are always
 * "Everyday food" and "Sometimes food". `variants.haunted.*` changes wording only: no action label, no rule.
 * The classification result copy keeps swiper-ui's `results.*` keys; the headline bands live in slots/Results.tsx.
 */
const COPY = {
  prompt: "Everyday food or Sometimes food?",
  "hint.first": "Sort each food. Get it right to grow your streak.",
  "action.sometimes.sub": "not every day",
  "action.everyday.sub": "most days",

  // swiper-ui draws the full stop after the feedback title itself, so these two carry none.
  "feedback.correct": "Correct",
  "feedback.wrong": "Not quite",

  "stat.points.sentence": "Score: {value} foods sorted right",
  "stat.streak.sentence": "Streak: {value} right in a row",
  "stat.remaining.sentence": "Cards left: {value}",

  "results.announce": "Your results are ready.",
  "results.score.title": "Your score",
  "results.score.caption": "Foods sorted into the right group.",
  "results.score.streak": "Longest streak: {bestStreak} in a row.",
  "results.score.high": "Food whiz!",
  "results.score.mid": "Nice sorting!",
  "results.score.low": "Good start. Let us look at the tricky ones.",
  "results.review.title": "Review these",
  "results.review.item": "{card}: {answer}",
  "results.review.empty": "Nothing to review. Perfect round!",

  "state.loading.title": "Setting the table…",
  "state.loading.body": "Your foods are on their way.",
  "state.empty.title": "No foods here yet",
  "state.empty.body": "This deck has no cards. Pick another game to play.",
  "state.error.title": "Oops, the cards got scrambled",
  "state.error.body": "We could not load the foods. Check your internet and try again.",
  "state.resume.title": "Welcome back",
  "state.resume.body": "You sorted {answered} of {total} foods. Keep going or start a fresh round?",

  "variants.haunted.prompt": "A spooky snack. Everyday food or Sometimes food?",
  "variants.haunted.hint.first": "Sort each snack. Get it right to grow your streak.",
  "variants.haunted.action.sometimes.sub": "a crypt treat",
  "variants.haunted.action.everyday.sub": "monster fuel",
  "variants.haunted.results.score.high": "Spooky snacks, sorted!",
  "variants.haunted.results.score.mid": "Spooky snacks, nearly there!",
  "variants.haunted.results.score.low": "The spooky snacks tricked you. Let us look at the sneaky ones.",
  "variants.haunted.results.review.title": "Haunted by these",
};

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
  // Curator-owned (design Q3). Thresholds: UK front-of-pack "high" per 100 g
  // (DHSC 2016) plus Nutri-Score grades from Open Food Facts. First match wins.
  expected: {
    rules: [
      {
        when: {
          any: [
            { field: "meta.nutriscore", in: ["d", "e"] },
            { field: "meta.sugar", gt: 22.5 },
            { field: "meta.satfat", gt: 5 },
            { field: "meta.salt", gt: 1.5 },
          ],
        },
        action: "sometimes",
      },
      {
        when: {
          all: [
            { field: "meta.nutriscore", in: ["a", "b"] },
            { not: { field: "meta.sugar", gt: 12.5 } },
          ],
        },
        action: "everyday",
      },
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
  copy: COPY,
});
