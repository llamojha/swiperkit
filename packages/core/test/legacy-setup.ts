// Shared by the legacy-session recorder and its test: the configs and decks of the recorded fixtures.
// Neutral ids only. Both configs use pause feedback so the `feedback` phase can be recorded.
import { card, classificationConfig, deckOf, engineFor, preferenceConfig } from "./fixtures.js";
import type { Engine } from "../src/index.js";

const cards = (traits: boolean) => [
  card("a", { expected: "yes", category: "one", explanation: "Because of a.", ...(traits ? { traits: { alpha: 1 } } : {}) }),
  card("b", { expected: "no", category: "two", ...(traits ? { traits: { beta: 0.5 } } : {}) }),
  card("c", { expected: "yes", category: "one", ...(traits ? { traits: { alpha: 0.5, beta: 1 } } : {}) }),
];

export function legacyEngines(): Record<"classification" | "preference", Engine> {
  const c = classificationConfig({ feedback: { timing: "pause" } });
  const p = preferenceConfig({ feedback: { timing: "pause" } });
  return {
    classification: engineFor(c, deckOf(cards(false), c)),
    preference: engineFor(p, deckOf(cards(true), p)),
  };
}

/** The action played at each step; mixed so tallies, flags, review and profile change. */
export const LEGACY_PLAY = ["yes", "yes", "no"] as const;

export type LegacyFixture = {
  recordedAtCommit: string;
  recordedBy: string;
  snapshots: Record<string, string>;
};
