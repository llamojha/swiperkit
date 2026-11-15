import { describe, expect, it } from "vitest";
import { resolveCopy } from "../src/copy/copy";
import { meterDeltasOf, meterTone } from "../src/views/deltas";
import { buildStats, decorateStats, defaultStats } from "../src/views/stats";
import { applied, barId, metersConfig, metersDeck, realEngine } from "./meters-fixtures";

const copy = resolveCopy({});
const counters = { points: 0, streak: 0, bestStreak: 0 };

function statsFor(bars: number, values?: Record<string, number>, opts: Parameters<typeof metersConfig>[0] = {}) {
  const config = metersConfig({ bars, ...opts });
  if (config.mode !== "meters") throw new Error("not meters");
  return buildStats({
    specs: defaultStats(config),
    counters,
    progress: { answered: 0, total: 4 },
    traitScores: [],
    meters: { config: config.meters, values: values ?? Object.fromEntries(config.meters.items.map((m) => [m.id, m.start])) },
    copy,
  });
}

describe("meters stats (Req 8.1, 9.1, 9.4)", () => {
  it("default stats declare one stat per bar, in order, for 1, 3, 6, 7 and 24 bars", () => {
    for (const bars of [1, 3, 6, 7, 24]) {
      const config = metersConfig({ bars });
      expect(defaultStats(config)).toEqual(Array.from({ length: bars }, (_, i) => ({ kind: "meter", meter: barId(i + 1) })));
    }
  });

  it("builds value, fill, label and the sentence with the risk sentence", () => {
    const [first, second, third] = statsFor(3, { "bar-1": 25, "bar-2": 100, "bar-3": 50 });
    expect(first).toMatchObject({ id: "bar-1", kind: "meter", label: "Bar 1", value: "25", fill: 0.25, loss: "min", preview: null });
    expect(first?.sentence).toBe("Bar 1: 25 of 100. The run ends if it reaches 0.");
    expect(second).toMatchObject({ value: "100", fill: 1, loss: "max" });
    expect(second?.sentence).toBe("Bar 2: 100 of 100. The run ends if it reaches 100.");
    expect(third?.sentence).toBe("Bar 3: 50 of 100.");
    expect(third?.loss).toBeUndefined();
  });

  it("says both ends for side both and nothing when no bar can end the run", () => {
    const [both] = statsFor(1, undefined, { endAt: { "bar-1": "both" } });
    expect(both?.sentence).toBe("Bar 1: 50 of 100. The run ends if it reaches 0 or 100.");
    expect(both?.loss).toBe("both");
    const [free] = statsFor(1, undefined, { noEnd: true });
    expect(free?.sentence).toBe("Bar 1: 50 of 100.");
  });

  it("builds a stat for every bar at each size", () => {
    for (const bars of [1, 3, 6, 7, 24]) expect(statsFor(bars)).toHaveLength(bars);
  });

  it("decorateStats puts deltas, with their tone, on bars and never a preview", () => {
    const stats = statsFor(2);
    const out = decorateStats(stats, {
      deltas: new Map([["bar-1", { value: -10, key: 1, tone: "bad" as const }]]),
      preview: new Map([["bar-1", { direction: "up" as const, strength: 3 as const }]]),
    });
    expect(out[0]?.delta).toEqual({ value: -10, key: 1, tone: "bad" });
    expect(out[0]?.preview).toBeNull();
    expect(out[1]?.delta).toBeNull();
  });
});

describe("meter deltas and tone (Req 8.2, 9.1)", () => {
  const config = metersConfig({ bars: 3 });
  const endWhen = config.mode === "meters" ? config.meters.endWhen : undefined;

  it("meterTone: toward the ending side is bad, away from it is good, the rest muted", () => {
    expect(meterTone(endWhen, "bar-1", -5)).toBe("bad"); // side min
    expect(meterTone(endWhen, "bar-1", 5)).toBe("good");
    expect(meterTone(endWhen, "bar-2", 5)).toBe("bad"); // side max
    expect(meterTone(endWhen, "bar-2", -5)).toBe("good");
    expect(meterTone(endWhen, "bar-3", 5)).toBe("muted"); // unlisted
    expect(meterTone(endWhen, "bar-1", 0)).toBe("muted");
    expect(meterTone(undefined, "bar-1", -5)).toBe("muted");
    expect(meterTone({ at: { "bar-1": "both" } }, "bar-1", -5)).toBe("muted");
    expect(meterTone(endWhen, "constructor", 5)).toBe("muted");
  });

  it("meterDeltasOf reads the applied change, so a clamped amount shows as applied", () => {
    // bar-1 is at 95 and the card adds 10: the engine clamps to 100, so the outcome says +5.
    const deck = metersDeck(3, [{ accept: [10, 0, 0], refuse: [0, 0, 0] }]);
    const engine = realEngine(metersConfig({ bars: 3, noEnd: true }), deck);
    const base = engine.createSession({ seed: 1 });
    const state = { ...base, meters: { ...base.meters, "bar-1": 95 } };
    const { outcome } = applied(engine.applyAction(state, "accept"));
    expect(meterDeltasOf(outcome ?? { meterDeltas: undefined })).toEqual([{ id: "bar-1", value: 5 }]);
  });

  it("meterDeltasOf is empty without meterDeltas", () => {
    expect(meterDeltasOf({ meterDeltas: undefined })).toEqual([]);
  });
});
