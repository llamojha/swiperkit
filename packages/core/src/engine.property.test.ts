import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { OutcomeSchema, SessionStateSchema } from "@swiperkit/schema";
import type { AppConfig, Deck, SessionState } from "@swiperkit/schema";
import { arbActionSequence, arbAppConfig, arbDeckFor } from "@swiperkit/schema/testing";
import { createEngine } from "./index.js";
import type { Engine } from "./index.js";

/** Group 2 knows only the `sequential` order (strategies arrive in group 3). */
const arbSequentialConfig = arbAppConfig().map((config): AppConfig => ({ ...config, order: { strategy: "sequential" } }));

type Scenario = {
  config: AppConfig;
  deck: Deck;
  engine: Engine;
  seed: number;
  /** Action ids: declared and unknown, possibly more than the deck has cards. */
  ids: string[];
  /** `strays[i]`: dispatch an `advance` before step `i`, whatever the phase. */
  strays: boolean[];
};

const arbScenario: fc.Arbitrary<Scenario> = arbSequentialConfig.chain((config) =>
  arbDeckFor(config).chain((deck) =>
    fc
      .record({
        ids: arbActionSequence(config, deck),
        strays: fc.array(fc.boolean(), { maxLength: deck.cards.length + 8 }),
        seed: fc.integer({ min: 0, max: 0xffffffff }),
      })
      .map(({ ids, strays, seed }) => {
        const created = createEngine({ config, deck });
        if (!created.ok) throw new Error(`generated pair rejected: ${JSON.stringify(created.error)}`);
        return { config, deck, engine: created.value, seed, ids, strays };
      }),
  ),
);

/** The card partition of Req 2.3: answers, the unanswered current card and the queue cover the deck once. */
function partition(state: SessionState): string[] {
  return [
    ...state.answers.map((a) => a.cardId),
    ...(state.phase === "answering" && state.current !== null ? [state.current] : []),
    ...state.queue,
  ].sort();
}

/** Structural invariants every reachable state keeps. */
function expectValidState({ engine, deck, config }: Scenario, state: SessionState): void {
  const total = deck.cards.length;
  expect(partition(state)).toEqual(deck.cards.map((c) => c.id).sort());
  expect(state.answers.length).toBeLessThanOrEqual(total);
  const progress = engine.progress(state);
  expect(progress.answered).toBe(state.answers.length);
  expect(progress.total).toBe(total);
  expect(progress.answered).toBeLessThanOrEqual(progress.total);
  expect(progress.position).toBeLessThanOrEqual(Math.max(total, 1));
  expect(progress.fraction).toBeGreaterThanOrEqual(0);
  expect(progress.fraction).toBeLessThanOrEqual(1);
  expect(SessionStateSchema.safeParse(state).success).toBe(true);

  if (state.phase === "complete") {
    expect(state.current).toBeNull();
    expect(state.queue).toEqual([]);
    expect(state.answers).toHaveLength(total);
    expect(progress.position).toBe(total);
  } else if (state.phase === "answering") {
    expect(engine.currentCard(state)).not.toBeNull();
    expect(state.answers.some((a) => a.cardId === state.current)).toBe(false);
  } else {
    expect(config.feedback.timing).toBe("pause");
    expect(state.current).toBe(state.answers.at(-1)?.cardId);
  }
}

/** What `dispatch` must answer for an action id, from the design pseudocode. */
function expectedCode(s: Scenario, state: SessionState, id: string): string | null {
  if (state.phase === "complete") return "session-complete";
  if (state.phase === "feedback") return "wrong-phase";
  if (!s.config.actions.some((a) => a.id === id)) return "unknown-action";
  const card = s.engine.currentCard(state);
  const allowed = card?.actions ?? s.config.actions.map((a) => a.id);
  return allowed.includes(id) ? null : "action-not-allowed";
}

describe("every card has at least one valid action (Req 17.1)", () => {
  it("each deck card allows at least one declared action, and the expected answer is playable", () => {
    fc.assert(
      fc.property(arbScenario, (s) => {
        const declared = s.config.actions.map((a) => a.id);
        for (const card of s.deck.cards) {
          const allowed = card.actions ?? declared;
          expect(allowed.length).toBeGreaterThan(0);
          expect(allowed.every((id) => declared.includes(id))).toBe(true);
          if (s.config.mode === "classification") expect(allowed).toContain(card.expected);
        }
      }),
    );
  });

  it("every card the engine presents offers actions, in declaration order, ending in a complete session", () => {
    fc.assert(
      fc.property(arbScenario, (s) => {
        const declared = s.config.actions.map((a) => a.id);
        let state = s.engine.createSession({ seed: s.seed });
        const presented: string[] = [];
        while (state.phase !== "complete") {
          if (state.phase === "feedback") {
            const next = s.engine.advance(state);
            if (!next.ok) throw new Error(next.error.message);
            state = next.value.state;
            continue;
          }
          const card = s.engine.currentCard(state);
          const actions = s.engine.availableActions(state);
          expect(card).not.toBeNull();
          expect(actions.length).toBeGreaterThan(0);
          expect(actions.map((a) => a.id)).toEqual(declared.filter((id) => (card?.actions ?? declared).includes(id)));
          presented.push(card?.id ?? "");
          const next = s.engine.applyAction(state, actions[0]?.id ?? "");
          if (!next.ok) throw new Error(next.error.message);
          state = next.value.state;
        }
        expect(presented).toEqual(s.deck.cards.map((c) => c.id));
      }),
    );
  });
});

describe("every declared action resolves to a valid transition (Req 17.2)", () => {
  it("each available action succeeds on every presented card and yields a valid state and outcome", () => {
    fc.assert(
      fc.property(arbScenario, (s) => {
        let state = s.engine.createSession({ seed: s.seed });
        for (const id of s.ids) {
          if (state.phase === "feedback") {
            const next = s.engine.advance(state);
            if (!next.ok) throw new Error(next.error.message);
            state = next.value.state;
          }
          if (state.phase !== "answering") break;
          const before = structuredClone(state);
          for (const action of s.engine.availableActions(state)) {
            const result = s.engine.applyAction(state, action.id);
            expect(result.ok, `${action.id} on ${state.current}`).toBe(true);
            if (!result.ok) continue;
            const { state: after, outcome } = result.value;
            expectValidState(s, after);
            expect(outcome).not.toBeNull();
            expect(OutcomeSchema.safeParse(outcome).success).toBe(true);
            expect(outcome).toMatchObject({
              cardId: state.current,
              actionId: action.id,
              step: state.answers.length + 1,
            });
            expect(outcome?.correct).toBe(
              s.config.mode === "classification" ? s.engine.currentCard(state)?.expected === action.id : null,
            );
            expect(after.lastOutcome).toEqual(outcome);
            expect(after.answers).toHaveLength(state.answers.length + 1);
            expect(after.phase).toBe(
              s.config.feedback.timing === "pause"
                ? "feedback"
                : state.queue.length === 0
                  ? "complete"
                  : "answering",
            );
          }
          expect(state).toEqual(before); // no branch changed the state it started from
          const step = s.engine.applyAction(state, id);
          if (step.ok) state = step.value.state; // unknown or disallowed ids leave the walk where it is
        }
      }),
      { numRuns: 50 },
    );
  });
});

describe("progress never exceeds deck length (Req 17.3, 9.2, 2.3, 15.2)", () => {
  it("holds, with the card partition, after every step of arbitrary sequences", () => {
    fc.assert(
      fc.property(arbScenario, (s) => {
        let state = s.engine.createSession({ seed: s.seed });
        expectValidState(s, state);
        s.ids.forEach((id, i) => {
          if (s.strays[i]) {
            const before = state;
            const stray = s.engine.advance(state);
            if (stray.ok) {
              expect(before.phase).toBe("feedback");
              state = stray.value.state;
            } else {
              expect(stray.error.code).toBe("wrong-phase");
              expect(state).toBe(before);
            }
            expectValidState(s, state);
          }
          if (state.phase === "feedback") {
            const next = s.engine.advance(state);
            if (!next.ok) throw new Error(next.error.message);
            state = next.value.state;
            expectValidState(s, state);
          }

          const before = structuredClone(state);
          const expected = expectedCode(s, state, id);
          const result = s.engine.applyAction(state, id);
          if (expected === null) {
            expect(result.ok).toBe(true);
            if (result.ok) state = result.value.state;
          } else {
            expect(result.ok).toBe(false);
            if (!result.ok) expect(result.error.code).toBe(expected);
            expect(state).toEqual(before);
          }
          expectValidState(s, state);
        });
      }),
    );
  });

  it("never lets actions after completion add answers", () => {
    fc.assert(
      fc.property(arbScenario, fc.integer({ min: 1, max: 5 }), (s, extra) => {
        let state = s.engine.createSession({ seed: s.seed });
        while (state.phase !== "complete") {
          const step =
            state.phase === "feedback"
              ? s.engine.advance(state)
              : s.engine.applyAction(state, s.engine.availableActions(state)[0]?.id ?? "");
          if (!step.ok) throw new Error(step.error.message);
          state = step.value.state;
        }
        for (let i = 0; i < extra; i++) {
          const declared = s.config.actions[0]?.id ?? "";
          const result = s.engine.applyAction(state, declared);
          expect(result.ok).toBe(false);
          if (!result.ok) expect(result.error.code).toBe("session-complete");
          expect(s.engine.advance(state).ok).toBe(false);
        }
        expect(s.engine.progress(state).answered).toBe(s.deck.cards.length);
      }),
    );
  });
});
