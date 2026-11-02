import { SCHEMA_VERSION, defineAppConfig } from "@swiperkit/schema";
import deck from "./deck.config";

/**
 * Words the player reads, on swiper-ui's copy keys (swiper-ui design "Copy keys"). The three answers are always
 * Recycling, Garbage and Compost. `variants.haunted.*` changes wording only: no action label, no rule.
 * "Check your local rules too." appears once, in `app.instruction`.
 */
const COPY = {
  prompt: "Which bin does it go in?",
  "hint.first": "Swipe each thing to its bin. Get it right to grow your streak.",
  "action.recycle.sub": "blue bin",
  "action.garbage.sub": "garbage bin",
  "action.compost.sub": "green bin",

  // swiper-ui draws the full stop after the feedback title itself, so these two carry none.
  "feedback.correct": "Correct",
  "feedback.wrong": "Not quite",

  "stat.points.sentence": "Score: {value} things sorted right",
  "stat.streak.sentence": "Streak: {value} right in a row",
  "stat.remaining.sentence": "Things left: {value}",

  "results.announce": "Your results are ready.",
  "results.score.title": "Your score",
  "results.score.caption": "Things sorted into the right bin.",
  "results.score.streak": "Longest streak: {bestStreak} in a row.",
  "results.score.high": "Sorting star!",
  "results.score.mid": "Nice sorting!",
  "results.score.low": "Good start. Let us look at the tricky ones.",
  "results.review.title": "Review these",
  "results.review.item": "{card}: {answer}",
  "results.review.empty": "Nothing to review. Perfect round!",

  "state.loading.title": "Emptying the bins…",
  "state.loading.body": "Your things are on their way.",
  "state.empty.title": "Nothing to sort yet",
  "state.empty.body": "This game has no cards. Pick another one.",
  "state.error.title": "Oops, we dropped the bin",
  "state.error.body": "We could not load the cards. Please try again.",
  "state.resume.title": "Welcome back",
  "state.resume.body": "You sorted {answered} of {total} things. Keep going or start a fresh round?",

  "variants.haunted.prompt": "A spooky leftover. Which bin does it go in?",
  "variants.haunted.hint.first": "Swipe each spooky thing to its bin. Get it right to grow your streak.",
  "variants.haunted.action.recycle.sub": "the blue crypt",
  "variants.haunted.action.garbage.sub": "the bin of doom",
  "variants.haunted.action.compost.sub": "the green grave",
  "variants.haunted.results.score.high": "Master of the bins!",
  "variants.haunted.results.score.mid": "The bins are nearly tamed!",
  "variants.haunted.results.score.low": "The bins tricked you. Let us look at the sneaky ones.",
  "variants.haunted.results.review.title": "Haunted by these",
};

// All behaviour lives here and in deck.config.ts. The app/ folder is a thin shell.
export default defineAppConfig({
  schemaVersion: SCHEMA_VERSION,
  app: {
    id: "recycle",
    name: "Which Bin?",
    instruction: "Pick the bin for each thing. Check your local rules too.",
    description: "A two-minute game: sort everyday household items into Recycling, Garbage or Compost, using Toronto's rules.",
  },
  deck,
  mode: "classification",
  actions: [
    { id: "recycle", label: "Recycling", direction: "right", key: "ArrowRight" },
    { id: "garbage", label: "Garbage", direction: "left", key: "ArrowLeft" },
    { id: "compost", label: "Compost", direction: "up", key: "ArrowUp" },
  ],
  expected: {
    rules: [
      { when: { field: "meta.bin", eq: "Blue Bin" }, action: "recycle" },
      { when: { field: "meta.bin", eq: "Green Bin" }, action: "compost" },
      { when: { field: "meta.bin", eq: "Garbage Bin" }, action: "garbage" },
    ],
    otherwise: "skip-card",
  },
  effects: {
    onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "expected" }],
    onWrong: [{ streak: "reset" }, { review: true }, { tally: "expected" }],
  },
  feedback: { timing: "pause" },
  order: { strategy: "shuffle" },
  result: [{ strategy: "score-summary" }, { strategy: "category-breakdown", by: "expected" }],
  theme: { id: "recycle", variants: [{ id: "haunted", label: "Haunted" }] },
  copy: COPY,
});
