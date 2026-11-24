// Lesson lines of meters mode: ordering rules, golden worked example, M3, timing (Req 5.5 to 5.9, 12.8, 12.9, N3).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Card, Deck, SessionState } from "@swiperkit/schema";
import { arbMetersConfig, arbMetersDeck } from "@swiperkit/schema/testing";
import { GOLDEN_CARDS, metersCard, metersConfig, metersDeck, metersEngine } from "../test/meters-fixtures.js";
import { classificationConfig } from "../test/fixtures.js";
import { createEngine } from "./index.js";
import type { Engine } from "./index.js";
import { lessonLines } from "./lessons.js";

const row = (a: string) => Object.fromEntries(["alpha", "beta", "gamma"].map((m) => [m, `${a}_${m}`]));
const withLessons = {
  deck: {
    id: "sample-deck",
    input: { path: "data/raw/items.csv", format: "csv" },
    map: { id: "code", title: "name", explanation: "note", lessons: { yes: "lesson_yes", no: "lesson_no" }, meters: { yes: row("yes"), no: row("no") }, source: { dataset: "sample", idField: "code" } },
    select: { size: 10, seed: 1 },
  },
  result: [{ strategy: "meter-summary" }, { strategy: "lessons", limit: 3 }],
};

/** The golden cards with a lesson line per action, a fallback note, and r08 without its `no` line. */
const GOLDEN = GOLDEN_CARDS.map((c) => {
  const id = c["id"] as string;
  return { ...c, explanation: `note ${id}`, lessons: id === "r08" ? { yes: `lesson ${id} yes` } : { yes: `lesson ${id} yes`, no: `lesson ${id} no` } };
});

function play(e: Engine, actions: string[]): SessionState {
  let state = e.createSession({ seed: 1 });
  for (const a of actions) {
    if (state.phase === "complete") break;
    const t = e.applyAction(state, a);
    if (!t.ok) throw new Error(t.error.message);
    state = t.value.state;
  }
  return state;
}
const lessonSection = (e: Engine, s: SessionState) => e.getResult(s)?.sections[1];
const brief = (l: { cardId: string; actionId: string; meter: string | null; delta: number; text: string; source: string; pinned: boolean }) => [
  l.cardId, l.actionId, l.meter, l.delta, l.text, l.source, l.pinned,
];

describe("golden worked example, lesson lines (Req 12.9)", () => {
  const e = metersEngine(GOLDEN, withLessons);

  it("run A: ends on the fifth card, the ending answer is pinned, five lines are available", () => {
    const state = play(e, Array(8).fill("yes"));
    const section = lessonSection(e, state);
    expect(section).toMatchObject({ kind: "lessons", available: 5 });
    expect(section?.kind === "lessons" && section.lines.map(brief)).toEqual([
      ["r05", "yes", "gamma", -10, "lesson r05 yes", "lesson", true],
      ["r01", "yes", "gamma", -25, "lesson r01 yes", "lesson", false],
      ["r03", "yes", "gamma", 20, "lesson r03 yes", "lesson", false],
    ]);
  });

  it("run B: finishes with no pin; ties pick the better ranked bar", () => {
    const state = play(e, ["no", "yes", "no", "yes", "no", "yes", "no", "yes"]);
    const section = lessonSection(e, state);
    expect(section).toMatchObject({ kind: "lessons", available: 8 });
    expect(section?.kind === "lessons" && section.lines.map(brief)).toEqual([
      ["r07", "no", "gamma", -25, "lesson r07 no", "lesson", false],
      ["r04", "yes", "gamma", -20, "lesson r04 yes", "lesson", false],
      ["r05", "no", "gamma", 15, "lesson r05 no", "lesson", false],
    ]);
  });

  it("the fallback case: r08 answered no uses the note", () => {
    const e8 = metersEngine(GOLDEN, { ...withLessons, result: [{ strategy: "meter-summary" }, { strategy: "lessons", limit: 8 }] });
    const state = play(e8, ["no", "yes", "no", "yes", "no", "yes", "no", "no"]);
    const section = lessonSection(e8, state);
    const line = section?.kind === "lessons" ? section.lines.find((l) => l.cardId === "r08") : undefined;
    expect(line).toMatchObject({ actionId: "no", text: "note r08", source: "explanation" });
  });
});

describe("lessonLines: ordering rules", () => {
  const config = metersConfig();
  const lines = (cards: Record<string, unknown>[], actions: string[], limit = 8, cfg = config) => {
    const e = metersEngine(cards);
    return lessonLines(cfg, metersDeck(cards), play(e, actions), limit);
  };
  const L = (id: string, extra: Record<string, unknown> = {}) => ({ lessons: { yes: `yes ${id}`, no: `no ${id}` }, ...extra });

  it("a tie on the driver picks the bar with the better rank (more movement, then declaration order)", () => {
    // beta moves 10 and 5 in total, alpha 10 and 0: beta ranks first; card a ties alpha and beta at 10
    const out = lines([metersCard("a", [10, 10, 0], [0, 0, 0], L("a")), metersCard("b", [0, 5, 0], [0, 0, 0], L("b"))], ["yes", "yes"]);
    expect(out.lines.map((l) => [l.cardId, l.meter])).toEqual([["a", "beta"], ["b", "beta"]]);
  });

  it("a tie between bars with equal movement goes to the first declared", () => {
    const out = lines([metersCard("a", [10, 10, 0], [0, 0, 0], L("a"))], ["yes"]);
    expect(out.lines[0]).toMatchObject({ meter: "alpha", delta: 10, meterLabel: "Alpha" });
  });

  it("equal absolute deltas keep answer order; a larger delta of the same driver comes first", () => {
    const out = lines(
      [metersCard("a", [5, 0, 0], [0, 0, 0], L("a")), metersCard("b", [-5, 0, 0], [0, 0, 0], L("b")), metersCard("c", [9, 0, 0], [0, 0, 0], L("c"))],
      ["yes", "yes", "yes"],
    );
    expect(out.lines.map((l) => l.cardId)).toEqual(["c", "a", "b"]);
  });

  it("an answer with no movement has no driver, is listed last, with meter null and delta 0", () => {
    const out = lines([metersCard("a", [0, 0, 0], [0, 0, 0], L("a")), metersCard("b", [1, 0, 0], [0, 0, 0], L("b"))], ["yes", "yes"]);
    expect(out.lines.map((l) => [l.cardId, l.meter, l.meterLabel, l.delta])).toEqual([["b", "alpha", "Alpha", 1], ["a", null, null, 0]]);
  });

  it("a clamped answer counts its applied delta, not its amount", () => {
    const out = lines([metersCard("a", [0, 0, -80], [0, 0, 0], L("a"))], ["yes"]);
    expect(out.lines[0]).toMatchObject({ meter: "gamma", delta: -50 });
  });

  it("skips an answer with neither a lesson nor an explanation, and falls back to the explanation", () => {
    const out = lines(
      [metersCard("a", [3, 0, 0], [0, 0, 0]), metersCard("b", [2, 0, 0], [0, 0, 0], { explanation: "why b" }), metersCard("c", [1, 0, 0], [0, 0, 0], L("c"))],
      ["yes", "yes", "yes"],
    );
    expect(out.available).toBe(2);
    expect(out.lines.map((l) => [l.cardId, l.text, l.source])).toEqual([["b", "why b", "explanation"], ["c", "yes c", "lesson"]]);
  });

  it("a lesson for the other action does not count; the explanation is used", () => {
    const out = lines([metersCard("a", [1, 0, 0], [0, 0, 0], { lessons: { no: "only no" }, explanation: "note" })], ["yes"]);
    expect(out.lines[0]).toMatchObject({ text: "note", source: "explanation" });
  });

  it.each([1, 3, 8])("limit %i cuts the list and leaves `available` whole", (limit) => {
    const cards = Array.from({ length: 8 }, (_, i) => metersCard(`c${i}`, [i + 1, 0, 0], [0, 0, 0], L(`c${i}`)));
    const out = lines(cards, Array(8).fill("yes"), limit);
    expect(out.lines).toHaveLength(limit);
    expect(out.available).toBe(8);
    expect(out.lines[0]?.cardId).toBe("c7");
  });

  it("pins the ending line only on an early end, and only that line", () => {
    const cards = [metersCard("a", [1, 0, 0], [0, 0, 0], L("a")), metersCard("b", [0, 0, -50], [0, 0, 0], L("b")), metersCard("c", [9, 0, 0], [0, 0, 0], L("c"))];
    const early = lines(cards, ["yes", "yes", "yes"]);
    expect(early.lines.map((l) => [l.cardId, l.pinned])).toEqual([["b", true], ["a", false]]);
    const normal = lines(cards.slice(0, 1).concat(cards.slice(2)), ["yes", "yes"]);
    expect(normal.lines.map((l) => l.pinned)).toEqual([false, false]);
  });

  it("an early end whose ending answer has no text pins nothing", () => {
    const cards = [metersCard("a", [1, 0, 0], [0, 0, 0], L("a")), metersCard("b", [0, 0, -50], [0, 0, 0])];
    expect(lines(cards, ["yes", "yes"]).lines.map((l) => l.pinned)).toEqual([false]);
  });

  it("an early end on the first card pins that card", () => {
    const out = lines([metersCard("a", [0, 0, -50], [0, 0, 0], L("a")), metersCard("b", [5, 0, 0], [0, 0, 0], L("b"))], ["yes", "yes"]);
    expect(out.lines.map((l) => [l.cardId, l.pinned])).toEqual([["a", true]]);
  });

  it("keeps long text as it is (the schema caps it at 300) and never throws on odd input", () => {
    const long = "x".repeat(300);
    const out = lines([metersCard("a", [1, 0, 0], [0, 0, 0], { lessons: { yes: long } })], ["yes"]);
    expect(out.lines[0]?.text).toHaveLength(300);
    const state = play(metersEngine([metersCard("a", [1, 0, 0], [0, 0, 0])]), ["yes"]);
    const stray = { ...state, answers: [{ ...(state.answers[0] as object), cardId: "gone" }] } as SessionState;
    expect(lessonLines(config, metersDeck([metersCard("a", [1, 0, 0], [0, 0, 0])]), stray, 3)).toEqual({ lines: [], available: 0 });
  });

  it("returns nothing outside meters mode", () => {
    expect(lessonLines(classificationConfig(), { schemaVersion: "0.1.0", id: "d", cards: [] } as unknown as Deck, { answers: [] } as unknown as SessionState, 3)).toEqual({ lines: [], available: 0 });
  });
});

describe("M3: lesson lines are a function of the answers, a subset of the available lines, within the limit", () => {
  it("holds", () => {
    fc.assert(
      fc.property(
        arbMetersConfig({ maxMeters: 8, endWhen: true }).chain((config) =>
          arbMetersDeck(config).chain((deck) =>
            fc.record({
              config: fc.constant(config),
              deck: fc.constant(deck),
              picks: fc.array(fc.nat(), { minLength: deck.cards.length, maxLength: deck.cards.length }),
              limit: fc.integer({ min: 1, max: 8 }),
              seed: fc.integer({ min: 0, max: 0xffffffff }),
              keep: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
            }),
          ),
        ),
        ({ config, deck: raw, picks, limit, seed, keep }) => {
          // give some actions a lesson line, the rest fall back to the card's own explanation (or nothing)
          const deck: Deck = {
            ...raw,
            cards: raw.cards.map((c): Card => ({
              ...c,
              lessons: Object.fromEntries((config.actions.map((a) => a.id)).filter((_, i) => keep[i % 4]).map((id) => [id, `${c.id} ${id}`])),
            })),
          };
          const created = createEngine({ config, deck });
          if (!created.ok) throw new Error("rejected");
          const e = created.value;
          let state = e.createSession({ seed });
          while (state.phase !== "complete") {
            if (state.phase === "feedback") {
              const adv = e.advance(state);
              if (!adv.ok) throw new Error("advance");
              state = adv.value.state;
              continue;
            }
            const acts = e.availableActions(state);
            const t = e.applyAction(state, (acts[(picks[state.answers.length] ?? 0) % acts.length] as { id: string }).id);
            if (!t.ok) throw new Error("apply");
            state = t.value.state;
          }
          const out = lessonLines(config, deck, state, limit);
          const again = lessonLines(config, deck, { ...state, points: 99, seed: 7 } as SessionState, limit);
          expect(again).toEqual(out); // a function of the answers alone

          const textOf = (cardId: string, actionId: string) => {
            const c = deck.cards.find((x) => x.id === cardId);
            return c?.lessons?.[actionId] ?? c?.explanation;
          };
          const available = state.answers.filter((a) => textOf(a.cardId, a.actionId) !== undefined);
          expect(out.available).toBe(available.length);
          expect(out.lines.length).toBe(Math.min(limit, available.length));
          for (const l of out.lines) expect(available.some((a) => a.cardId === l.cardId && a.actionId === l.actionId)).toBe(true);
          expect(new Set(out.lines.map((l) => `${l.cardId}/${l.actionId}`)).size).toBe(out.lines.length);

          const last = state.answers.at(-1);
          const pinnable = state.ended !== undefined && last !== undefined && textOf(last.cardId, last.actionId) !== undefined;
          expect(out.lines.filter((l) => l.pinned)).toHaveLength(pinnable ? 1 : 0);
          if (pinnable) expect(out.lines[0]?.pinned).toBe(true);
        },
      ),
      { numRuns: 150 },
    );
  });
});

describe("timing guard (N3)", () => {
  it("orders 1000 answers over 24 bars well under a second", () => {
    const ids = Array.from({ length: 24 }, (_, i) => `bar-${String.fromCharCode(97 + (i % 26))}${i}`);
    const config = metersConfig();
    const base = { ...config, meters: { items: ids.map((id) => ({ id, label: id, start: 500, min: 0, max: 1000 })) } };
    const cards = Array.from({ length: 1000 }, (_, i) => ({
      id: `c${i}`,
      title: `Card ${i}`,
      source: { dataset: "sample", id: `c${i}` },
      lessons: { yes: `line ${i}` },
      meters: { yes: Object.fromEntries(ids.map((id, k) => [id, ((i * 7 + k * 3) % 21) - 10])), no: Object.fromEntries(ids.map((id) => [id, 0])) },
    }));
    const deck = { schemaVersion: "0.1.0", id: "sample-deck", cards } as unknown as Deck;
    const state = { answers: cards.map((c) => ({ cardId: c.id, actionId: "yes" })) } as unknown as SessionState;
    const started = performance.now();
    const out = lessonLines(base as unknown as typeof config, deck, state, 8);
    expect(performance.now() - started).toBeLessThan(500);
    expect(out.available).toBe(1000);
  });
});
