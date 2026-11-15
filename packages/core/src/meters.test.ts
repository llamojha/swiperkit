import { describe, expect, it } from "vitest";
import { parseAppConfig, parseDeck } from "@swiperkit/schema";
import type { AppConfig, Card, MetersModeConfig } from "@swiperkit/schema";
import { applyMeterStep, endedBy, replay } from "./meters.js";

function config(over: Record<string, unknown> = {}, items?: unknown[]): MetersModeConfig {
  const r = parseAppConfig({
    schemaVersion: "0.1.0",
    app: { id: "sample-app", name: "Sample", instruction: "Balance." },
    mode: "meters",
    deck: {
      id: "sample-deck",
      input: { path: "data/raw/items.csv", format: "csv" },
      map: {
        id: "code",
        title: "name",
        meters: {
          yes: { alpha: "a", beta: "b", gamma: "c" },
          no: { alpha: "a", beta: "b", gamma: "c" },
        },
        source: { dataset: "sample", idField: "code" },
      },
      select: { size: 5, seed: 1 },
    },
    actions: [
      { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
      { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
    ],
    meters: {
      items: items ?? [
        { id: "alpha", label: "Alpha", start: 50 },
        { id: "beta", label: "Beta", start: 5, min: 0, max: 10 },
        { id: "gamma", label: "Gamma", start: 0, min: -10, max: 10 },
      ],
      endWhen: { at: { alpha: "min", beta: "both" } },
    },
    order: { strategy: "sequential" },
    result: [{ strategy: "meter-summary" }],
    theme: { id: "sample-theme" },
    ...over,
  });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.value as MetersModeConfig;
}

const cardOf = (id: string, yes: [number, number, number], no: [number, number, number] = [0, 0, 0]): Card => {
  const row = ([a, b, c]: [number, number, number]) => ({ alpha: a, beta: b, gamma: c });
  const r = parseDeck({
    schemaVersion: "0.1.0",
    id: "sample-deck",
    cards: [{ id, title: id, source: { dataset: "sample", id }, meters: { yes: row(yes), no: row(no) } }],
  });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.value.cards[0] as Card;
};

describe("applyMeterStep", () => {
  const c = config();
  const start = { alpha: 50, beta: 5, gamma: 0 };

  it("adds the amounts and reports non-zero applied deltas in declaration order", () => {
    const s = applyMeterStep(c, start, cardOf("a", [10, -2, 0]), "yes");
    expect(s.meters).toEqual({ alpha: 60, beta: 3, gamma: 0 });
    expect(s.deltas).toEqual([
      { meter: "alpha", delta: 10 },
      { meter: "beta", delta: -2 },
    ]);
  });

  it("clamps at the low limit and reports the applied, smaller change", () => {
    const s = applyMeterStep(c, { alpha: 5, beta: 5, gamma: -8 }, cardOf("a", [-30, 0, -9]), "yes");
    expect(s.meters).toEqual({ alpha: 0, beta: 5, gamma: -10 });
    expect(s.deltas).toEqual([
      { meter: "alpha", delta: -5 },
      { meter: "gamma", delta: -2 },
    ]);
  });

  it("clamps at the high limit", () => {
    const s = applyMeterStep(c, { alpha: 95, beta: 9, gamma: 0 }, cardOf("a", [20, 5, 0]), "yes");
    expect(s.meters).toEqual({ alpha: 100, beta: 10, gamma: 0 });
    expect(s.deltas).toEqual([
      { meter: "alpha", delta: 5 },
      { meter: "beta", delta: 1 },
    ]);
  });

  it("starting on a limit, a push past it changes nothing", () => {
    const s = applyMeterStep(c, { alpha: 100, beta: 0, gamma: 0 }, cardOf("a", [30, -3, 0]), "yes");
    expect(s.meters).toEqual({ alpha: 100, beta: 0, gamma: 0 });
    expect(s.deltas).toEqual([]);
  });

  it("zero amount is no change and never -0", () => {
    const s = applyMeterStep(c, start, cardOf("a", [0, 0, 0]), "yes");
    expect(s.deltas).toEqual([]);
    expect(Object.is(s.meters["gamma"], 0)).toBe(true);
    const neg = applyMeterStep(c, { alpha: 50, beta: 5, gamma: -0 }, cardOf("a", [0, 0, -0]), "yes");
    expect(Object.is(neg.meters["gamma"], 0)).toBe(true);
  });

  it("reads the chosen action's row only", () => {
    const card = cardOf("a", [10, 0, 0], [-10, 0, 0]);
    expect(applyMeterStep(c, start, card, "no").meters["alpha"]).toBe(40);
  });

  it("is total: a missing card, an action the card lacks or an unknown action changes nothing", () => {
    expect(applyMeterStep(c, start, undefined, "yes").meters).toEqual(start);
    expect(applyMeterStep(c, start, cardOf("a", [10, 0, 0]), "skip").meters).toEqual(start);
    expect(applyMeterStep(c, start, cardOf("a", [10, 0, 0]), "__proto__").meters).toEqual(start);
  });

  it("does not mutate its inputs", () => {
    const input = { ...start };
    applyMeterStep(c, input, cardOf("a", [10, 0, 0]), "yes");
    expect(input).toEqual(start);
  });
});

describe("endedBy", () => {
  const c = config(); // alpha: min; beta: both; gamma: not listed
  it("matches the listed side of a meter", () => {
    expect(endedBy(c, { alpha: 0, beta: 5, gamma: 0 })).toEqual({ meter: "alpha", side: "min" });
    expect(endedBy(c, { alpha: 100, beta: 5, gamma: 0 })).toBeNull(); // max of alpha is not listed
  });
  it("both matches either side and reports the side reached", () => {
    expect(endedBy(c, { alpha: 50, beta: 0, gamma: 0 })).toEqual({ meter: "beta", side: "min" });
    expect(endedBy(c, { alpha: 50, beta: 10, gamma: 0 })).toEqual({ meter: "beta", side: "max" });
  });
  it("ignores an unlisted meter on its limit", () => {
    expect(endedBy(c, { alpha: 50, beta: 5, gamma: -10 })).toBeNull();
  });
  it("returns the first meter in declaration order when several qualify", () => {
    expect(endedBy(c, { alpha: 0, beta: 10, gamma: 0 })).toEqual({ meter: "alpha", side: "min" });
  });
  it("never ends a run without endWhen", () => {
    const { endWhen: _e, ...rest } = c.meters;
    const bare = { ...c, meters: rest } as AppConfig as MetersModeConfig;
    expect(endedBy(bare, { alpha: 0, beta: 0, gamma: -10 })).toBeNull();
  });
});

describe("replay", () => {
  const c = config();
  const cards = new Map([cardOf("a", [-30, 3, 4], [10, 0, 0]), cardOf("b", [-30, 3, 4])].map((x) => [x.id, x]));
  it("applies the answers from the start values and records applied deltas and the end", () => {
    const r = replay(c, cards, [
      { cardId: "a", actionId: "yes" },
      { cardId: "b", actionId: "yes" },
    ]);
    expect(r.meters).toEqual({ alpha: 0, beta: 10, gamma: 8 });
    expect(r.steps.map((s) => s.applied)).toEqual([
      [-30, 3, 4],
      [-20, 2, 4],
    ]);
    expect(r.steps[0]?.ended).toBeNull();
    expect(r.steps[1]?.ended).toEqual({ meter: "alpha", side: "min" });
  });
  it("replays no answers to the start values", () => {
    expect(replay(c, cards, []).meters).toEqual({ alpha: 50, beta: 5, gamma: 0 });
  });
  it("skips an unknown card without throwing", () => {
    expect(replay(c, cards, [{ cardId: "zzz", actionId: "yes" }]).steps[0]?.applied).toEqual([0, 0, 0]);
  });
});
