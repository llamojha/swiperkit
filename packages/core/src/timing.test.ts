import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { AppConfig, SessionState } from "@swiperkit/schema";
import { arbDeckFor } from "@swiperkit/schema/testing";
import { classificationConfig, engineFor, preferenceConfig } from "../test/fixtures.js";

const BUDGET_MS = 5;
const ROUNDS = 7;

const CONFIGS: [string, AppConfig][] = [
  ["classification, sequential, pause feedback", classificationConfig({ feedback: { timing: "pause" } })],
  ["classification, shuffle", classificationConfig({ order: { strategy: "shuffle" } })],
  ["preference, adaptive", preferenceConfig({ order: { strategy: "adaptive" } })],
];

describe("dispatch stays within its time budget on a 1000-card deck (N6)", () => {
  it.each(CONFIGS)("%s: median per-call time is under 5 ms", (_name, config) => {
    const deck = fc.sample(arbDeckFor(config, { min: 1000, max: 1000 }), { numRuns: 1, seed: 20261102 })[0];
    if (deck === undefined) throw new Error("no deck sampled");
    expect(deck.cards).toHaveLength(1000);
    const engine = engineFor(config, deck);

    /** Plays a whole session and returns the mean milliseconds per dispatch. */
    const round = (seed: number): number => {
      let state: SessionState = engine.createSession({ seed });
      let calls = 0;
      const started = performance.now();
      while (state.phase !== "complete") {
        const first = engine.availableActions(state)[0]?.id ?? "";
        const next = engine.dispatch(
          state,
          state.phase === "feedback" ? { type: "advance" } : { type: "action", actionId: first },
        );
        if (!next.ok) throw new Error(next.error.message);
        state = next.value.state;
        calls++;
      }
      return (performance.now() - started) / calls;
    };

    // The budget is judged on the median of the per-round means: one slow round on a loaded
    // machine cannot fail it, and each mean already spans about a thousand calls.
    round(0); // warm-up
    const means = Array.from({ length: ROUNDS }, (_, i) => round(i + 1)).sort((a, b) => a - b);
    expect(means[Math.floor(ROUNDS / 2)] ?? Infinity).toBeLessThan(BUDGET_MS);
  });
});
