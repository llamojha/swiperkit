// Properties of meters mode: invariants 1 to 7 restated for bars (Req 12.1 to 12.6) and M1, M2 (Req 12.8).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SessionStateSchema } from "@swiperkit/schema";
import type { AppConfig, Deck, SessionState } from "@swiperkit/schema";
import { arbMetersConfig, arbMetersDeck } from "@swiperkit/schema/testing";
import { createEngine } from "./index.js";
import type { Engine } from "./index.js";

type Scenario = { config: AppConfig; deck: Deck; engine: Engine; seed: number; picks: number[] };

const arbScenario = (options: { endWhen?: boolean } = {}): fc.Arbitrary<Scenario> =>
  arbMetersConfig({ maxMeters: 8, ...options }).chain((config) =>
    arbMetersDeck(config).chain((deck) =>
      fc
        .record({
          seed: fc.integer({ min: 0, max: 0xffffffff }),
          picks: fc.array(fc.nat(), { minLength: deck.cards.length, maxLength: deck.cards.length }),
        })
        .map(({ seed, picks }) => {
          const created = createEngine({ config, deck });
          if (!created.ok) throw new Error(`generated pair rejected: ${JSON.stringify(created.error)}`);
          return { config, deck, engine: created.value, seed, picks };
        }),
    ),
  );

type Run = { states: SessionState[]; outcomes: (ReturnType<Engine["applyAction"]> & { ok: true })["value"]["outcome"][] };

/** Plays one available action per card (chosen by `picks`), advancing past pause feedback, until `complete`. */
function run({ engine, seed, picks }: Scenario): Run {
  let state = engine.createSession({ seed });
  const states = [state];
  const outcomes: Run["outcomes"] = [];
  for (let i = 0; state.phase !== "complete" && i < 10_000; i++) {
    if (state.phase === "feedback") {
      const adv = engine.advance(state);
      if (!adv.ok) throw new Error(adv.error.message);
      state = adv.value.state;
      states.push(state);
      continue;
    }
    const actions = engine.availableActions(state);
    const action = actions[(picks[state.answers.length] ?? 0) % actions.length];
    if (action === undefined) throw new Error("no action available");
    const t = engine.applyAction(state, action.id);
    if (!t.ok) throw new Error(t.error.message);
    outcomes.push(t.value.outcome);
    state = t.value.state;
    states.push(state);
  }
  return { states, outcomes };
}

const bounds = (config: AppConfig) => (config.mode === "meters" ? config.meters.items : []);

describe("meters invariants 1 to 7 (Req 12.1 to 12.6)", () => {
  it("1, 2: every available action of every card applies without error and gives amounts", () => {
    fc.assert(
      fc.property(arbScenario(), (s) => {
        let state = s.engine.createSession({ seed: s.seed });
        while (state.phase === "answering") {
          const actions = s.engine.availableActions(state);
          expect(actions.length).toBeGreaterThan(0);
          for (const a of actions) expect(s.engine.applyAction(state, a.id).ok).toBe(true);
          const first = actions[0];
          const t = s.engine.applyAction(state, first?.id ?? "");
          if (!t.ok) throw new Error(t.error.message);
          state = t.value.state;
          if (state.phase === "feedback") {
            const adv = s.engine.advance(state);
            if (!adv.ok) throw new Error(adv.error.message);
            state = adv.value.state;
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it("3: answered never exceeds the deck length, early end included", () => {
    fc.assert(
      fc.property(arbScenario(), (s) => {
        for (const state of run(s).states) {
          const p = s.engine.progress(state);
          expect(p.answered).toBeLessThanOrEqual(p.total);
          expect(p.position).toBeLessThanOrEqual(Math.max(p.total, 1));
          expect(p.fraction).toBeLessThanOrEqual(1);
        }
      }),
      { numRuns: 100 },
    );
  });

  it("4: a completed run, early or normal, always has a result with a meter-summary", () => {
    fc.assert(
      fc.property(arbScenario(), (s) => {
        const { states } = run(s);
        const last = states.at(-1) as SessionState;
        expect(last.phase).toBe("complete");
        const result = s.engine.getResult(last);
        expect(result).not.toBeNull();
        expect(result?.total).toBe(s.deck.cards.length);
        expect(result?.sections.map((x) => x.kind)).toEqual(s.config.result.map(() => "meter-summary"));
      }),
      { numRuns: 100 },
    );
  });

  it("5: every bar stays inside [min, max] after every transition, and the state still parses", () => {
    fc.assert(
      fc.property(arbScenario(), (s) => {
        for (const state of run(s).states) {
          expect(SessionStateSchema.safeParse(state).success).toBe(true);
          for (const m of bounds(s.config)) {
            const v = state.meters?.[m.id] as number;
            expect(v).toBeGreaterThanOrEqual(m.min);
            expect(v).toBeLessThanOrEqual(m.max);
            expect(Object.is(v, -0)).toBe(false);
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it("6: the same seed and choices give the same states, outcomes and result", () => {
    fc.assert(
      fc.property(arbScenario(), (s) => {
        const a = run(s);
        const b = run(s);
        expect(b).toEqual(a);
        const last = a.states.at(-1) as SessionState;
        expect(s.engine.getResult(last)).toEqual(s.engine.getResult(b.states.at(-1) as SessionState));
      }),
      { numRuns: 100 },
    );
  });

  it("7: serialize then restore is lossless at every step, and a changed bar is rejected", () => {
    fc.assert(
      fc.property(arbScenario(), (s) => {
        const { states } = run(s);
        for (const state of states) expect(s.engine.restore(s.engine.serialize(state))).toEqual({ ok: true, value: state });
        const last = states.at(-1) as SessionState;
        const first = bounds(s.config)[0];
        if (first === undefined || last.meters === undefined) return;
        const bumped = { ...last, meters: { ...last.meters, [first.id]: (last.meters[first.id] as number) + 1 } };
        expect(s.engine.restore(s.engine.serialize(bumped)).ok).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});

describe("M1: without endWhen a run finishes with every card answered", () => {
  it("holds", () => {
    fc.assert(
      fc.property(arbScenario({ endWhen: false }), (s) => {
        const last = run(s).states.at(-1) as SessionState;
        expect(last.phase).toBe("complete");
        expect(last.answers).toHaveLength(s.deck.cards.length);
        expect(last.queue).toEqual([]);
        expect("ended" in last).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});

describe("M2: the run ends exactly when an answer leaves a listed bar on a listed side", () => {
  it("holds against an independent model of the bars", () => {
    fc.assert(
      fc.property(arbScenario({ endWhen: true }), (s) => {
        if (s.config.mode !== "meters") throw new Error("mode");
        const items = s.config.meters.items;
        const at = s.config.meters.endWhen?.at ?? {};
        const values = Object.fromEntries(items.map((m) => [m.id, m.start]));
        const cards = new Map(s.deck.cards.map((c) => [c.id, c]));
        const { states } = run(s);
        const final = states.at(-1) as SessionState;
        let expectedEnd: { meter: string; side: string } | null = null;
        let answered = 0;
        for (const answer of final.answers) {
          answered++;
          const row = cards.get(answer.cardId)?.meters?.[answer.actionId] ?? {};
          for (const m of items) values[m.id] = Math.min(m.max, Math.max(m.min, (values[m.id] as number) + (row[m.id] ?? 0)));
          const hit = items.find((m) => {
            const side = at[m.id];
            return side !== undefined && ((values[m.id] === m.min && side !== "max") || (values[m.id] === m.max && side !== "min"));
          });
          if (hit !== undefined) {
            const side = values[hit.id] === hit.min && at[hit.id] !== "max" ? "min" : "max";
            expectedEnd = { meter: hit.id, side };
            break; // never earlier, never later: the run stops at this answer
          }
        }
        expect(final.answers).toHaveLength(answered);
        if (expectedEnd === null) expect("ended" in final).toBe(false);
        else expect(final.ended).toEqual(expectedEnd);
        expect(final.queue.length).toBe(s.deck.cards.length - answered);
      }),
      { numRuns: 200 },
    );
  });
});
