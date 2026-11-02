import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { AppConfig, Card, Deck, SessionState } from "@swiperkit/schema";
import { arbActionSequence, arbAppConfig, arbDeckFor } from "@swiperkit/schema/testing";
import { createEngine } from "./index.js";
import type { Engine, ResultSection } from "./index.js";
import { readOwn } from "./own.js";
import { card, deckOf, engineFor, preferenceConfig } from "../test/fixtures.js";

const EPS = 1e-9;

/** Group 4 does not need the order strategies of group 3: cards come in deck order. */
const sequential = (config: AppConfig): AppConfig => ({ ...config, order: { strategy: "sequential" } });

type Scenario = { config: AppConfig; deck: Deck; engine: Engine; seed: number; ids: string[] };

function arbScenario(
  arbConfig: fc.Arbitrary<AppConfig>,
  deckOptions: { min?: number; max?: number } = {},
): fc.Arbitrary<Scenario> {
  return arbConfig.map(sequential).chain((config) =>
    arbDeckFor(config, deckOptions).chain((deck) =>
      fc
        .record({ ids: arbActionSequence(config, deck), seed: fc.integer({ min: 0, max: 0xffffffff }) })
        .map(({ ids, seed }) => {
          const created = createEngine({ config, deck });
          if (!created.ok) throw new Error(`generated pair rejected: ${JSON.stringify(created.error)}`);
          return { config, deck, engine: created.value, seed, ids };
        }),
    ),
  );
}

type Step = { before: SessionState; after: SessionState; card: Card; traitDeltas: Record<string, number> };

/**
 * Plays the session to completion. Each step uses the generated action id when it is available on
 * the current card, else the first available one; a pause-feedback session gets an `advance`.
 */
function drive(s: Scenario): { steps: Step[]; final: SessionState } {
  const { engine } = s;
  let state = engine.createSession({ seed: s.seed });
  const steps: Step[] = [];
  for (let i = 0; state.phase !== "complete"; i++) {
    const current = engine.currentCard(state);
    const available = engine.availableActions(state);
    const wanted = s.ids[i];
    const action = available.find((a) => a.id === wanted) ?? available[0];
    if (current === null || action === undefined) throw new Error("an answering session offers an action");
    const t = engine.applyAction(state, action.id);
    if (!t.ok) throw new Error(`${t.error.code}: ${t.error.message}`);
    const deltas: Record<string, number> = {};
    for (const d of t.value.outcome?.traitDeltas ?? []) deltas[d.trait] = d.delta;
    steps.push({ before: state, after: t.value.state, card: current, traitDeltas: deltas });
    state = t.value.state;
    if (state.phase === "feedback") {
      const adv = engine.advance(state);
      if (!adv.ok) throw new Error(`${adv.error.code}: ${adv.error.message}`);
      state = adv.value.state;
    }
  }
  return { steps, final: state };
}

const arbPreference = arbScenario(arbAppConfig({ mode: "preference" }));

describe("a completed deck always produces a result (Req 17.4, 11.7)", () => {
  it("returns null until complete, then one section per configured strategy, including empty decks", () => {
    const any = arbScenario(arbAppConfig(), { min: 0, max: 12 });
    fc.assert(
      fc.property(any, (s) => {
        const { steps, final } = drive(s);
        for (const step of steps) {
          expect(s.engine.getResult(step.before)).toBeNull();
          if (step.after.phase !== "complete") expect(s.engine.getResult(step.after)).toBeNull();
        }
        const result = s.engine.getResult(final);
        expect(result).not.toBeNull();
        expect(result?.answered).toBe(s.deck.cards.length);
        expect(result?.total).toBe(s.deck.cards.length);
        expect(result?.sections.map((x) => x.kind)).toEqual(s.config.result.map((r) => r.strategy));
      }),
      { numRuns: 150 },
    );
  });
});

describe("preference scores stay inside their declared range (Req 17.5, 10.3, 10.7)", () => {
  it("keeps 0 <= score <= 1 and |profile| <= exposure; seen scores are strictly inside (0, 1) when prior > 0", () => {
    fc.assert(
      fc.property(arbPreference, (s) => {
        const prior = s.config.traits?.prior ?? 1;
        const { steps, final } = drive(s);
        for (const state of [...steps.map((x) => x.after), final]) {
          for (const t of s.engine.traitScores(state)) {
            expect(t.score).toBeGreaterThanOrEqual(0);
            expect(t.score).toBeLessThanOrEqual(1);
            expect(Math.abs(t.raw)).toBeLessThanOrEqual(t.exposure + EPS);
            expect(t.percent).toBe(Math.round(100 * t.score));
            if (prior > 0 && t.seen) {
              expect(t.score).toBeGreaterThan(0);
              expect(t.score).toBeLessThan(1);
            }
          }
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("trait scores move toward the answer and never reach 1 with a prior (Req 10.4, 10.6-10.9)", () => {
  it("moves each score between its old value and 0.5 + 0.5·c, and keeps `seen` iff exposure > 0", () => {
    fc.assert(
      fc.property(arbPreference, (s) => {
        const { steps } = drive(s);
        for (const step of steps) {
          const olds = s.engine.traitScores(step.before);
          const news = s.engine.traitScores(step.after);
          news.forEach((now, i) => {
            const old = olds[i];
            if (old === undefined) throw new Error("score vectors have equal length");
            expect(now.seen).toBe(now.exposure > 0);
            if (!now.seen) expect([now.score, now.percent]).toEqual([0.5, 50]);
            const w = readOwn(step.card.traits, now.trait) ?? 0;
            if (w === 0) {
              expect(now.score).toBeCloseTo(old.score, 12);
              return;
            }
            const c = (step.traitDeltas[now.trait] ?? 0) / w;
            const target = 0.5 + 0.5 * c;
            const lo = Math.min(old.score, target) - EPS;
            const hi = Math.max(old.score, target) + EPS;
            expect(now.score).toBeGreaterThanOrEqual(lo);
            expect(now.score).toBeLessThanOrEqual(hi);
          });
        }
      }),
      { numRuns: 200 },
    );
  });

  it("is non-decreasing in the profile at fixed exposure and prior", () => {
    fc.assert(
      fc.property(
        arbPreference,
        fc.double({ min: 0.001, max: 50, noNaN: true }),
        fc.double({ min: -1, max: 1, noNaN: true }),
        fc.double({ min: -1, max: 1, noNaN: true }),
        (s, exposure, f1, f2) => {
          const [lo, hi] = f1 <= f2 ? [f1, f2] : [f2, f1];
          const trait = s.config.traits?.items[0]?.id ?? "";
          const at = (fraction: number): number => {
            const base = s.engine.createSession({ seed: s.seed });
            const state: SessionState = {
              ...base,
              profile: { ...base.profile, [trait]: fraction * exposure },
              exposure: { ...base.exposure, [trait]: exposure },
            };
            return s.engine.traitScores(state)[0]?.score ?? Number.NaN;
          };
          expect(at(hi)).toBeGreaterThanOrEqual(at(lo));
        },
      ),
      { numRuns: 200 },
    );
  });

  it("equals the raw formula with prior 0 and the prior formula otherwise", () => {
    fc.assert(
      fc.property(arbPreference, (s) => {
        const prior = s.config.traits?.prior ?? 1;
        for (const t of s.engine.traitScores(drive(s).final)) {
          if (!t.seen) continue;
          const raw = Math.min(1, Math.max(0, 0.5 + (0.5 * t.raw) / (t.exposure + prior)));
          expect(t.score).toBe(raw);
        }
      }),
      { numRuns: 100 },
    );
  });

  it("stays strictly inside (0, 1) after a run of 1000 full-weight loves when prior > 0", () => {
    fc.assert(
      fc.property(fc.double({ min: 0.001, max: 10, noNaN: true }), (prior) => {
        const config = preferenceConfig({
          traits: { prior, items: [{ id: "alpha", label: "Alpha" }] },
          result: [{ strategy: "trait-profile", archetypes: { alpha: "First" }, fallback: "Neutral" }],
        });
        const deck = deckOf(
          Array.from({ length: 1000 }, (_, i) => card(`c${i}`, { traits: { alpha: 1 } })),
          config,
        );
        const engine = engineFor(config, deck);
        let state = engine.createSession({ seed: 7 });
        while (state.phase !== "complete") {
          const t = engine.applyAction(state, "yes");
          if (!t.ok) throw new Error(t.error.message);
          state = t.value.state;
        }
        const alpha = engine.traitScores(state)[0];
        expect(alpha?.seen).toBe(true);
        expect(alpha?.score).toBeGreaterThan(0.99);
        expect(alpha?.score).toBeLessThan(1);
      }),
      { numRuns: 20 },
    );
  });
});

describe("recommendation match is a bounded weighted mean (Req 11.5, 11.8, 11.9)", () => {
  const arbRecommend = arbScenario(
    arbAppConfig({ mode: "preference" }).filter((c) => c.result.some((r) => r.strategy === "recommend")),
    { max: 12 },
  );

  /** Fisher-Yates driven by generated integers, so the permutation is a property input. */
  const arbPermutation = (n: number): fc.Arbitrary<number[]> =>
    fc.array(fc.nat(), { minLength: n, maxLength: n }).map((keys) =>
      keys.map((k, i) => [k, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, i]) => i),
    );

  const recommendOf = (engine: Engine, state: SessionState) => {
    const found = engine.getResult(state)?.sections.find((x): x is Extract<ResultSection, { kind: "recommend" }> => x.kind === "recommend");
    if (found === undefined) throw new Error("no recommend section");
    return found;
  };

  it("keeps match in [0, 1], follows the weighted-mean definition and ranks by (-match, id)", () => {
    fc.assert(
      fc.property(arbRecommend, (s) => {
        const { final } = drive(s);
        const scores = s.engine.traitScores(final);
        const { items } = recommendOf(s.engine, final);
        const topN = s.config.result.flatMap((r) => (r.strategy === "recommend" ? [r.topN] : []))[0] ?? 0;
        const catalog = s.deck.catalog ?? [];
        expect(items).toHaveLength(Math.min(topN, catalog.length));

        for (const item of items) {
          const source = catalog.find((c) => c.id === item.id);
          if (source === undefined) throw new Error("recommended item is not in the catalog");
          const carried = scores.flatMap((t) => {
            const w = readOwn(source.traits, t.trait);
            return w === undefined ? [] : [{ w, score: t.score }];
          });
          const positive = carried.filter((c) => c.w > 0);
          expect(item.match).toBeGreaterThanOrEqual(0);
          expect(item.match).toBeLessThanOrEqual(1);
          expect(item.percent).toBe(Math.round(100 * item.match));
          if (positive.length === 0) {
            expect(item.match).toBe(0);
            continue;
          }
          const total = positive.reduce((sum, c) => sum + c.w, 0);
          expect(item.match).toBeCloseTo(positive.reduce((sum, c) => sum + c.w * c.score, 0) / total, 9);
          if (positive.length === 1) expect(item.match).toBeCloseTo(positive[0]?.score ?? Number.NaN, 9);
          if (positive.every((c) => c.w === positive[0]?.w)) {
            expect(item.match).toBeCloseTo(positive.reduce((sum, c) => sum + c.score, 0) / positive.length, 9);
          }
        }
        items.slice(1).forEach((item, i) => {
          const prev = items[i];
          if (prev === undefined) return;
          expect(prev.match >= item.match).toBe(true);
          if (prev.match === item.match) expect(prev.id < item.id).toBe(true);
        });
      }),
      { numRuns: 150 },
    );
  });

  it("gives the same ranked list for every catalog order", () => {
    fc.assert(
      fc.property(
        arbRecommend.chain((s) =>
          arbPermutation((s.deck.catalog ?? []).length).map((order) => ({ s, order })),
        ),
        ({ s, order }) => {
          const { final } = drive(s);
          const catalog = s.deck.catalog ?? [];
          const shuffled: Deck = { ...s.deck, catalog: order.map((i) => catalog[i] as (typeof catalog)[number]) };
          const other = createEngine({ config: s.config, deck: shuffled });
          if (!other.ok) throw new Error(JSON.stringify(other.error));
          expect(recommendOf(other.value, final)).toEqual(recommendOf(s.engine, final));
        },
      ),
      { numRuns: 150 },
    );
  });
});
