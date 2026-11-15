import { SCHEMA_VERSION, defineAppConfig } from "@swiperkit/schema";
import deck from "./deck.config";

// All behaviour lives here and in deck.config.ts. The app/ folder is a thin shell.
const COPY = {
  prompt: "A request lands on your desk.",
  "hint.first": "Swipe right to accept, left to deny. Keep Budget, Trust and Time above zero.",
  "action.accept.sub": "say yes",
  "action.deny.sub": "say no",
  "results.meters.title": "Where the week left you",
  "results.meters.finished": "You got through launch week. Here is how the bars ended.",
  "results.meters.ended": "The week stopped early. {label} reached its {limit}.",
  "results.lessons.title": "What shaped the week",
  "results.lessons.empty": "No choices to look back on this time.",
  "state.loading.title": "Clearing your desk",
  "state.loading.body": "The requests are on their way.",
  "state.empty.title": "No requests today",
  "state.empty.body": "There is nothing on your desk right now. Try again in a moment.",
  "state.error.title": "The desk is stuck",
  "state.error.body": "The requests could not be loaded. Reload the page to try again.",
  "state.resume.title": "Welcome back to launch week",
  "state.resume.body": "You have answered {answered} of {total} requests.",
  "variants.haunted.prompt": "A late request creeps onto your desk.",
  "variants.haunted.hint.first": "Swipe right to accept, left to deny. If a bar empties, the week is lost.",
  "variants.haunted.action.accept.sub": "say yes, if you dare",
  "variants.haunted.action.deny.sub": "say no, quietly",
  "variants.haunted.results.meters.title": "What is left of the week",
  "variants.haunted.results.meters.finished": "You lived through launch week. These bars are what remain.",
  "variants.haunted.results.meters.ended": "The week faded early. {label} reached its {limit}.",
  "variants.haunted.results.lessons.title": "What haunted the week",
};

export default defineAppConfig({
  schemaVersion: SCHEMA_VERSION,
  app: {
    id: "launch-week",
    name: "Launch Week",
    instruction: "Accept or deny each request and keep Budget, Trust and Time above zero.",
    description:
      "Run one launch week as a project lead. Every request you accept or deny moves Budget, Trust and Time, and you see which choices shaped the week.",
  },
  deck,
  mode: "meters",
  actions: [
    { id: "accept", label: "Accept", direction: "right", key: "ArrowRight" },
    { id: "deny", label: "Deny", direction: "left", key: "ArrowLeft" },
  ],
  meters: {
    items: [
      { id: "budget", label: "Budget", start: 50, min: 0, max: 100 },
      { id: "trust", label: "Trust", start: 50, min: 0, max: 100 },
      { id: "time", label: "Time", start: 50, min: 0, max: 100 },
    ],
    endWhen: { at: { budget: "min", trust: "min", time: "min" } },
  },
  order: { strategy: "shuffle" },
  result: [{ strategy: "meter-summary" }, { strategy: "lessons", limit: 3 }],
  copy: COPY,
  theme: { id: "launch-week", variants: [{ id: "haunted", label: "Haunted" }] },
});
