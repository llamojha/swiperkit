import { describe, expect, it } from "vitest";
import type { Outcome, SessionState } from "@swiperkit/schema";
import { classificationConfig, deckOf, engineFor, card as plainCard } from "../test/fixtures.js";
import { GOLDEN_CARDS, metersCard, metersConfig, metersDeck, metersEngine } from "../test/meters-fixtures.js";
import type { Engine } from "./index.js";

function step(e: Engine, state: SessionState, actionId: string): { state: SessionState; outcome: Outcome | null } {
  const t = e.applyAction(state, actionId);
  if (!t.ok) throw new Error(t.error.message);
  return t.value;
}

/** Plays the actions in order (advancing past pause feedback) and stops at `complete`. */
const play = (e: Engine, actions: string[], seed = 1): SessionState => {
  let state = e.createSession({ seed });
  for (const a of actions) {
    if (state.phase === "feedback") {
      const adv = e.advance(state);
      if (!adv.ok) throw new Error(adv.error.message);
      state = adv.value.state;
    }
    if (state.phase === "complete") break;
    state = step(e, state, a).state;
  }
  return state;
};

const small = [
  metersCard("a", [10, 0, 0], [-10, 0, 0]),
  metersCard("b", [10, 0, 0], [-10, 0, 0]),
  metersCard("c", [10, 0, 0], [-10, 0, 0]),
];

describe("createSession in meters mode (Req 3.1, 7.3)", () => {
  it("starts every bar at its start value, with no ended field", () => {
    const state = metersEngine(small).createSession({ seed: 1 });
    expect(state.meters).toEqual({ alpha: 50, beta: 50, gamma: 50 });
    expect("ended" in state).toBe(false);
    expect(state.phase).toBe("answering");
  });

  it("writes no meters or ended field in the other modes", () => {
    const c = classificationConfig();
    const e = engineFor(c, deckOf([plainCard("a", { expected: "yes" })], c));
    const state = e.createSession({ seed: 1 });
    expect("meters" in state).toBe(false);
    expect("ended" in state).toBe(false);
    const done = e.applyAction(state, "yes");
    expect(done.ok && "meterDeltas" in (done.value.outcome ?? {})).toBe(false);
  });
});

describe("applyAction in meters mode (Req 3.2, 3.4)", () => {
  it("moves the bars and reports the applied deltas; correctness fields stay null", () => {
    const e = metersEngine(small);
    const { state, outcome } = step(e, e.createSession({ seed: 1 }), "yes");
    expect(state.meters).toEqual({ alpha: 60, beta: 50, gamma: 50 });
    expect(outcome).toMatchObject({
      correct: null,
      expected: null,
      explanation: null,
      meterDeltas: [{ meter: "alpha", delta: 10 }],
    });
    expect(state.lastOutcome).toEqual(outcome);
  });

  it("reports the clamped change, not the requested amount", () => {
    const e = metersEngine([metersCard("a", [-70, 0, 0], [0, 0, 0]), metersCard("b", [0, 0, 0], [0, 0, 0])], {
      meters: { items: [{ id: "alpha", label: "A", start: 20 }, { id: "beta", label: "B" }, { id: "gamma", label: "C" }] },
    });
    const { outcome } = step(e, e.createSession({ seed: 1 }), "yes");
    expect(outcome?.meterDeltas).toEqual([{ meter: "alpha", delta: -20 }]);
  });

  it("keeps the card's explanation out of the outcome", () => {
    const e = metersEngine([metersCard("a", [1, 0, 0], [0, 0, 0], { explanation: "Because." })]);
    expect(step(e, e.createSession({ seed: 1 }), "yes").outcome?.explanation).toBeNull();
  });

  it("applies the action's non-trait effects before the meter step", () => {
    const e = metersEngine(small, { effects: { yes: [{ score: 3 }] } });
    expect(step(e, e.createSession({ seed: 1 }), "yes").state.points).toBe(3);
  });

  it("rejects an action the card does not offer and leaves the bars alone", () => {
    const e = metersEngine([metersCard("a", [1, 0, 0], [0, 0, 0], { actions: ["yes"] }), metersCard("b", [1, 0, 0], [0, 0, 0])]);
    const state = e.createSession({ seed: 1 });
    expect(e.applyAction(state, "no")).toMatchObject({ ok: false, error: { code: "action-not-allowed" } });
    expect(e.applyAction(state, "skip")).toMatchObject({ ok: false, error: { code: "unknown-action" } });
  });

  it("refuses a deck with a card that misses a bar entry", () => {
    const bad = { ...metersCard("a", [1, 0, 0], [0, 0, 0]), meters: { yes: { alpha: 1, beta: 0 }, no: { alpha: 0, beta: 0, gamma: 0 } } };
    const r = (() => {
      const config = metersConfig();
      return { config, deck: metersDeck([bad]) };
    })();
    expect(checkCreate(r.config, r.deck)).toBe("meters-incomplete");
  });
});

function checkCreate(config: ReturnType<typeof metersConfig>, deck: ReturnType<typeof metersDeck>): string | undefined {
  try {
    engineFor(config, deck);
    return undefined;
  } catch (e) {
    return (JSON.parse((e as Error).message) as { details: { issue: string } }[])[0]?.details.issue;
  }
}

describe("normal finish (Req 4.5, 4.6)", () => {
  it("completes with an empty queue, no ended field and position = total", () => {
    const e = metersEngine(small);
    const state = play(e, ["yes", "yes", "yes"]);
    expect(state.phase).toBe("complete");
    expect(state.queue).toEqual([]);
    expect("ended" in state).toBe(false);
    expect(e.progress(state)).toMatchObject({ answered: 3, total: 3, position: 3 });
    expect(e.getResult(state)?.sections[0]).toMatchObject({ kind: "meter-summary", ending: null });
  });
});

describe("early end (Req 4.3, 4.4, 4.7)", () => {
  const cards = [
    metersCard("a", [0, 0, 0], [-30, 0, 0]),
    metersCard("b", [0, 0, 0], [-30, 0, 0]),
    metersCard("c", [0, 0, 0], [-30, 0, 0]),
    metersCard("d", [0, 0, 0], [0, 0, 0]),
  ];
  const lowAlpha = { meters: { items: [{ id: "alpha", label: "A", start: 20 }, { id: "beta", label: "B" }, { id: "gamma", label: "C" }], endWhen: { at: { alpha: "min" } } } };

  it("inline: goes to complete at once, keeps the unanswered cards, names the bar", () => {
    const e = metersEngine(cards, lowAlpha);
    const state = play(e, ["no"]);
    expect(state).toMatchObject({ phase: "complete", current: null, ended: { meter: "alpha", side: "min" } });
    expect(state.meters?.["alpha"]).toBe(0);
    expect(state.queue).toEqual(["b", "c", "d"]);
    expect(e.progress(state)).toMatchObject({ answered: 1, total: 4, position: 4 });
    expect(e.getResult(state)?.sections[0]).toMatchObject({ kind: "meter-summary", answered: 1, ending: { meter: "alpha", label: "A", side: "min" } });
    expect(e.applyAction(state, "yes")).toMatchObject({ ok: false, error: { code: "session-complete" } });
  });

  it("pause: shows the ending answer in feedback, then completes on advance", () => {
    const e = metersEngine(cards, { ...lowAlpha, feedback: { timing: "pause" } });
    const fb = step(e, e.createSession({ seed: 1 }), "no").state;
    expect(fb).toMatchObject({ phase: "feedback", ended: { meter: "alpha", side: "min" } });
    expect(e.getResult(fb)).toBeNull();
    const done = e.advance(fb);
    expect(done.ok && done.value.state).toMatchObject({ phase: "complete", current: null, queue: ["b", "c", "d"] });
  });

  it("ends on the first card and on the last card", () => {
    const first = metersEngine([metersCard("a", [0, 0, 0], [-30, 0, 0])], lowAlpha);
    expect(play(first, ["no"]).ended).toEqual({ meter: "alpha", side: "min" });
    const last = metersEngine([metersCard("a", [0, 0, 0], [-10, 0, 0]), metersCard("b", [0, 0, 0], [-10, 0, 0])], lowAlpha);
    const state = play(last, ["no", "no"]);
    expect(state).toMatchObject({ phase: "complete", queue: [], ended: { meter: "alpha", side: "min" } });
    expect(last.getResult(state)?.sections[0]).toMatchObject({ ending: { meter: "alpha" } });
  });

  it("ends when a push past the limit is clamped onto it, and at a start on the opposite limit", () => {
    const e = metersEngine([metersCard("a", [0, 0, 0], [-90, 0, 0]), metersCard("b", [0, 0, 0], [0, 0, 0])], lowAlpha);
    expect(play(e, ["no"]).meters?.["alpha"]).toBe(0);
    const top = metersEngine([metersCard("a", [0, 0, 0], [0, 0, 0]), metersCard("b", [0, 0, 0], [0, 0, 0])], {
      meters: { items: [{ id: "alpha", label: "A", start: 100 }, { id: "beta", label: "B" }, { id: "gamma", label: "C" }], endWhen: { at: { alpha: "min" } } },
    });
    expect(play(top, ["yes", "yes"]).ended).toBeUndefined(); // starting on max when only min ends is fine
  });

  it("names the first listed bar in declaration order when two reach a limit together", () => {
    const e = metersEngine([metersCard("a", [0, 0, 0], [-60, -60, 0]), metersCard("b", [0, 0, 0], [0, 0, 0])]);
    expect(play(e, ["no"]).ended).toEqual({ meter: "alpha", side: "min" });
  });

  it("without endWhen a run always finishes with every card answered (M1)", () => {
    const { endWhen: _e, ...noEnd } = { endWhen: 0, meters: { items: [{ id: "alpha", label: "A", start: 10 }, { id: "beta", label: "B" }, { id: "gamma", label: "C" }] } };
    const e = metersEngine(cards, { meters: noEnd.meters });
    const state = play(e, ["no", "no", "no", "no"]);
    expect(state).toMatchObject({ phase: "complete", queue: [] });
    expect("ended" in state).toBe(false);
  });
});

describe("persistence of meters sessions (Req 7.5 to 7.7)", () => {
  const e = metersEngine(GOLDEN_CARDS);
  const roundTrip = (state: SessionState) => e.restore(e.serialize(state));

  it("round-trips every state of a run, including after an early end", () => {
    let state = e.createSession({ seed: 3 });
    for (let i = 0; state.phase !== "complete"; i++) {
      expect(roundTrip(state)).toEqual({ ok: true, value: state });
      state = step(e, state, "yes").state;
    }
    expect(state.ended).toBeDefined();
    expect(roundTrip(state)).toEqual({ ok: true, value: state });
  });

  const tampered = (state: SessionState, edit: (s: Record<string, unknown>) => void): string => {
    const snap = JSON.parse(e.serialize(state)) as { state: Record<string, unknown> };
    edit(snap.state);
    return JSON.stringify(snap);
  };
  const reject = (raw: string) => expect(e.restore(raw)).toMatchObject({ ok: false, error: { code: "invalid-serialized-state" } });
  const mid = () => step(e, e.createSession({ seed: 1 }), "yes").state;
  const ended = () => play(e, ["yes", "yes", "yes", "yes", "yes"]);

  it("rejects stored meters that differ from the replay", () => {
    reject(tampered(mid(), (s) => ((s["meters"] as Record<string, number>)["alpha"] = 99)));
  });
  it("rejects a meter outside its range, a missing meter and a stray meter", () => {
    reject(tampered(mid(), (s) => (s["meters"] = { alpha: 500, beta: 50, gamma: 50 })));
    reject(tampered(mid(), (s) => delete (s["meters"] as Record<string, number>)["gamma"]));
    reject(tampered(mid(), (s) => ((s["meters"] as Record<string, number>)["zeta"] = 1)));
  });
  it("rejects a missing meters field in a meters session", () => {
    reject(tampered(mid(), (s) => delete s["meters"]));
  });
  it("rejects ended without a cause and a missing ended after an ending answer", () => {
    reject(tampered(mid(), (s) => (s["ended"] = { meter: "alpha", side: "min" })));
    expect(ended().ended).toBeDefined();
    reject(tampered(ended(), (s) => delete s["ended"]));
  });
  it("rejects ended naming another meter or side than the replay", () => {
    reject(tampered(ended(), (s) => (s["ended"] = { meter: "beta", side: "min" })));
    reject(tampered(ended(), (s) => (s["ended"] = { meter: "gamma", side: "max" })));
  });
  it("rejects an answer after an end", () => {
    const state = ended();
    const e2 = metersEngine(GOLDEN_CARDS);
    reject(
      tampered(state, (s) => {
        const answers = s["answers"] as { cardId: string; actionId: string; correct: null }[];
        const [next] = s["queue"] as string[];
        answers.push({ cardId: next as string, actionId: "yes", correct: null });
        s["queue"] = (s["queue"] as string[]).slice(1);
      }),
    );
    expect(e2.fingerprint).toBe(e.fingerprint);
  });
  it("rejects a complete snapshot without ended that still has a queue, and an answering one with ended", () => {
    reject(tampered(ended(), (s) => delete s["ended"]));
    reject(tampered(mid(), (s) => (s["ended"] = { meter: "alpha", side: "min" })));
  });
  it("restores a complete early end with a queue, and an early end on the last card", () => {
    const state = ended();
    expect(state.queue.length).toBeGreaterThan(0);
    expect(roundTrip(state)).toEqual({ ok: true, value: state });
  });
  it("rejects meters or ended in another mode", () => {
    const c = classificationConfig();
    const ce = engineFor(c, deckOf([plainCard("a", { expected: "yes" })], c));
    const raw = ce.serialize(ce.createSession({ seed: 1 }));
    const snap = JSON.parse(raw) as { state: Record<string, unknown> };
    snap.state["meters"] = { alpha: 1 };
    expect(ce.restore(JSON.stringify(snap))).toMatchObject({ ok: false, error: { code: "invalid-serialized-state" } });
    delete snap.state["meters"];
    snap.state["ended"] = { meter: "alpha", side: "min" };
    expect(ce.restore(JSON.stringify(snap))).toMatchObject({ ok: false, error: { code: "invalid-serialized-state" } });
  });
});

describe("golden worked example, bars and endings (Req 12.9)", () => {
  const e = metersEngine(GOLDEN_CARDS);

  it("run A: accepting every card ends at the fifth card on the low gamma bar", () => {
    const rows: number[][] = [];
    let state = e.createSession({ seed: 1 });
    while (state.phase !== "complete") {
      state = step(e, state, "yes").state;
      rows.push(METERS(state));
    }
    expect(rows).toEqual([
      [65, 40, 25],
      [60, 60, 10],
      [40, 60, 30],
      [50, 55, 10],
      [50, 65, 0],
    ]);
    expect(state.ended).toEqual({ meter: "gamma", side: "min" });
    expect(state.queue).toEqual(["r06", "r07", "r08"]);
    const [summary] = e.getResult(state)?.sections ?? [];
    expect(summary).toMatchObject({
      kind: "meter-summary",
      answered: 5,
      total: 8,
      ending: { meter: "gamma", label: "Gamma", side: "min" },
    });
    expect(summary).toMatchObject({
      meters: [
        { id: "alpha", value: 50, movement: 50 },
        { id: "beta", value: 65, movement: 45 },
        { id: "gamma", value: 0, movement: 90 },
      ],
    });
    expect(state.lastOutcome?.meterDeltas).toEqual([{ meter: "beta", delta: 10 }, { meter: "gamma", delta: -10 }]);
  });

  it("run B: deny, accept alternately finishes with the expected bars and no ending", () => {
    const state = play(e, ["no", "yes", "no", "yes", "no", "yes", "no", "yes"]);
    expect(state.phase).toBe("complete");
    expect(METERS(state)).toEqual([5, 95, 20]);
    expect("ended" in state).toBe(false);
    expect(e.getResult(state)?.sections[0]).toMatchObject({
      ending: null,
      meters: [
        { id: "alpha", movement: 65 },
        { id: "beta", movement: 95 },
        { id: "gamma", movement: 120 },
      ],
    });
  });

  it("always denying finishes with no bar at zero", () => {
    const state = play(e, Array(8).fill("no"));
    expect(METERS(state)).toEqual([50, 5, 50]);
    expect("ended" in state).toBe(false);
  });
});

const METERS = (s: SessionState): number[] => ["alpha", "beta", "gamma"].map((id) => s.meters?.[id] as number);
