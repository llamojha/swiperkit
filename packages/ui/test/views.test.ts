import { describe, expect, it } from "vitest";
import type { Outcome, TraitScore } from "../src/contract-stub";
import { resolveCopy } from "../src/copy/copy";
import { computeDeltas, deltaTone, formatDelta } from "../src/views/deltas";
import { buildAnnouncement, buildFeedback, composeAnnouncement, nextCardAnnouncement, subjectOf } from "../src/views/feedback";
import { hintLine } from "../src/views/hint";
import { NO_PREVIEW, previewFor, strengthOf } from "../src/views/preview";
import { buildStats, decorateStats, defaultStats } from "../src/views/stats";
import { classificationConfig, classificationDeck, likeAction, makeCard, passAction, preferenceConfig, preferenceDeck } from "./fixtures";
import { must, mustEngine } from "./stub-engine";

const copy = resolveCopy({});

describe("stats (Req 11)", () => {
  it("default stats follow the mode", () => {
    expect(defaultStats(classificationConfig()).map((s) => s.kind)).toEqual(["points", "streak", "remaining"]);
    expect(defaultStats(preferenceConfig())).toEqual([
      { kind: "trait", trait: "calm" },
      { kind: "trait", trait: "bold" },
      { kind: "trait", trait: "curious" },
    ]);
  });

  it("builds counter stats with a value, label and sentence", () => {
    const stats = buildStats({
      specs: [{ kind: "points" }, { kind: "streak" }, { kind: "best-streak" }, { kind: "remaining" }, { kind: "answered" }],
      counters: { points: 3, streak: 2, bestStreak: 4 },
      progress: { answered: 5, total: 8 },
      traitScores: [],
      copy,
    });
    expect(stats.map((s) => [s.id, s.value, s.label, s.sentence])).toEqual([
      ["points", "3", "Score", "Score: 3"],
      ["streak", "2", "Streak", "Streak: 2 in a row"],
      ["best-streak", "4", "Best", "Best streak: 4 in a row"],
      ["remaining", "3", "Left", "Cards left: 3"],
      ["answered", "5", "Done", "Cards answered: 5"],
    ]);
    expect(stats.every((s) => s.fill === null && s.seen)).toBe(true);
  });

  it("shows an unseen trait as '--' with an empty gauge and a 'not seen yet' sentence", () => {
    const engine = mustEngine(preferenceConfig(), preferenceDeck());
    const state = engine.createSession({ seed: 1 });
    const [calm] = buildStats({
      specs: [{ kind: "trait", trait: "calm" }],
      counters: { points: 0, streak: 0, bestStreak: 0 },
      progress: engine.progress(state),
      traitScores: engine.traitScores(state),
      copy,
    });
    expect(calm).toMatchObject({ value: "--", fill: 0, seen: false, label: "Calm", sentence: "Calm: not seen yet." });
  });

  it("shows a seen trait as a percent with the neutral note", () => {
    const engine = mustEngine(preferenceConfig(), preferenceDeck());
    const { state } = must(engine.applyAction(engine.createSession({ seed: 1 }), "like"));
    const [calm] = buildStats({
      specs: [{ kind: "trait", trait: "calm" }],
      counters: { points: 0, streak: 0, bestStreak: 0 },
      progress: engine.progress(state),
      traitScores: engine.traitScores(state),
      copy,
    });
    // weight 1, prior 1, full love: 0.5 + 0.5 x 1/2 = 75%
    expect(calm).toMatchObject({ value: "75%", seen: true, sentence: "Calm: 75 percent. 50 percent is neutral." });
    expect(calm?.fill).toBeCloseTo(0.75);
  });

  it("decorateStats marks, dims and attaches deltas and pulse keys without touching counters", () => {
    const base = buildStats({
      specs: [{ kind: "points" }, { kind: "trait", trait: "calm" }, { kind: "trait", trait: "bold" }],
      counters: { points: 0, streak: 0, bestStreak: 0 },
      progress: { answered: 0, total: 4 },
      traitScores: [
        { trait: "calm", label: "Calm", raw: 0, exposure: 0, seen: false, score: 0.5, percent: 50 },
        { trait: "bold", label: "Bold", raw: 0, exposure: 0, seen: false, score: 0.5, percent: 50 },
      ],
      copy,
    });
    const out = decorateStats(base, {
      preview: new Map([["calm", { direction: "up" as const, strength: 2 as const }]]),
      deltas: new Map([["calm", { value: 12, key: 3 }]]),
      pulseKeys: { calm: 2 },
    });
    expect(out.map((s) => [s.id, s.preview?.direction ?? null, s.dimmed, s.delta?.value ?? null, s.pulseKey])).toEqual([
      ["points", null, true, null, 0],
      ["calm", "up", false, 12, 2],
      ["bold", null, true, null, 0],
    ]);
    const idle = decorateStats(base, {});
    expect(idle.every((s) => !s.dimmed && s.preview === null)).toBe(true);
  });
});

describe("preview (Req 12)", () => {
  const config = preferenceConfig();
  const calmBold = makeCard("x", { traits: { calm: 0.9, bold: 0.9, curious: 0.2 } });

  it("buckets strength at 1/3 and 2/3", () => {
    expect([0.1, 1 / 3, 0.34, 2 / 3, 0.67, 1].map(strengthOf)).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it("marks every carried trait with the sign of the dragged action's coefficient", () => {
    const up = previewFor({ config, card: calmBold, action: likeAction, copy });
    expect([...up.marks]).toEqual([
      ["calm", { direction: "up", strength: 3 }],
      ["bold", { direction: "up", strength: 3 }],
      ["curious", { direction: "up", strength: 1 }],
    ]);
    const down = previewFor({ config, card: calmBold, action: passAction, copy });
    expect([...down.marks.values()].every((m) => m.direction === "down")).toBe(true);
  });

  it("names traits by weight descending, ties in declaration order", () => {
    const up = previewFor({ config, card: calmBold, action: likeAction, copy });
    expect(up.line).toBe("Love it: Calm, Bold and Curious go up");
    const byWeight = previewFor({ config, card: makeCard("y", { traits: { calm: 0.2, bold: 0.9 } }), action: passAction, copy });
    expect(byWeight.line).toBe("Not for me: Bold and Calm go down");
  });

  it("shows nothing for a zero coefficient, an uncarried trait set, or classification", () => {
    const zero = { ...config, effects: { like: [{ traits: 0.5 }, { traits: -0.5 }], pass: [] } };
    expect(previewFor({ config: zero, card: calmBold, action: likeAction, copy })).toBe(NO_PREVIEW);
    expect(previewFor({ config, card: makeCard("z"), action: likeAction, copy })).toBe(NO_PREVIEW);
    expect(previewFor({ config: classificationConfig(), card: calmBold, action: likeAction, copy })).toBe(NO_PREVIEW);
  });

  it("does not preview custom effects", () => {
    const custom = { ...config, effects: { like: [{ custom: "boost" }], pass: [] } };
    expect(previewFor({ config: custom, card: calmBold, action: likeAction, copy })).toBe(NO_PREVIEW);
  });
});

describe("deltas (Req 13)", () => {
  const score = (trait: string, percent: number, seen = true): TraitScore => ({
    trait, label: trait, raw: 0, exposure: seen ? 1 : 0, seen, score: percent / 100, percent,
  });
  const traits = preferenceConfig().traits;

  it("is after minus before, only for traits the card carries, in declaration order", () => {
    const d = computeDeltas({
      traits,
      card: makeCard("c", { traits: { bold: 0.4, calm: 1 } }),
      before: [score("calm", 60), score("bold", 70), score("curious", 50)],
      after: [score("calm", 72), score("bold", 64), score("curious", 50)],
    });
    expect(d).toEqual([{ trait: "calm", value: 12 }, { trait: "bold", value: -6 }]);
  });

  it("counts an unseen trait as 50", () => {
    const d = computeDeltas({
      traits,
      card: makeCard("c", { traits: { calm: 1 } }),
      before: [score("calm", 50, false)],
      after: [score("calm", 75)],
    });
    expect(d).toEqual([{ trait: "calm", value: 25 }]);
    expect(computeDeltas({ traits, card: makeCard("c", { traits: { calm: 1 } }), before: null, after: [score("calm", 75)] })).toEqual([{ trait: "calm", value: 25 }]);
  });

  it("formats with a true minus sign and picks a tone", () => {
    expect(formatDelta(12)).toBe("+12");
    expect(formatDelta(-6)).toBe("\u22126");
    expect(formatDelta(0)).toBe("0");
    expect([12, -6, 0].map(deltaTone)).toEqual(["good", "bad", "muted"]);
  });
});

describe("feedback and announcements (Req 14, 15)", () => {
  const classification = (timing: "pause" | "inline" | "end" | "none" = "inline") => {
    const config = classificationConfig(timing);
    const engine = mustEngine(config, classificationDeck());
    return { config, engine, state: engine.createSession({ seed: 1 }) };
  };

  it("classification, correct: check, words, the expected label and the Why text", () => {
    const { config, engine, state } = classification();
    const { outcome } = must(engine.applyAction(state, "odd")); // c1 = 1, odd
    if (!outcome) throw new Error("outcome");
    const view = buildFeedback({ config, outcome, copy, subject: "Number 1", key: 7 });
    expect(view).toEqual({
      tone: "good", icon: "check", subject: "Number 1", title: "Correct.", text: "It is Odd.", why: "1 is odd.", key: 7,
    });
    const text = buildAnnouncement({ config, outcome, copy, subject: "Number 1", key: 7, deltas: [] });
    expect(text).toBe("Number 1: correct. Number 1 is Odd. Score 1. Streak 1 in a row. Press the Why button to hear why.");
  });

  it("classification, wrong: cross and the right group named, no streak in the announcement", () => {
    const { config, engine, state } = classification();
    const { outcome } = must(engine.applyAction(state, "even"));
    if (!outcome) throw new Error("outcome");
    expect(buildFeedback({ config, outcome, copy, subject: "Number 1", key: 1 })).toMatchObject({
      tone: "bad", icon: "cross", title: "Not quite.", text: "It is Odd.",
    });
    expect(buildAnnouncement({ config, outcome, copy, subject: "Number 1", key: 1, deltas: [] })).toBe(
      "Number 1: not quite. Number 1 is Odd. Score 0. Press the Why button to hear why.",
    );
  });

  it("omits the Why hint without an explanation", () => {
    const { config, engine, state } = classification();
    const { outcome } = must(engine.applyAction(state, "odd"));
    if (!outcome) throw new Error("outcome");
    const bare = { ...outcome, explanation: null };
    expect(buildFeedback({ config, outcome: bare, copy, subject: "S", key: 1 })?.why).toBeNull();
    expect(buildAnnouncement({ config, outcome: bare, copy, subject: "S", key: 1, deltas: [] })).not.toContain("Why");
  });

  it("end and none timing give no line and an empty answer announcement", () => {
    for (const timing of ["end", "none"] as const) {
      const { config, engine, state } = classification(timing);
      const { outcome } = must(engine.applyAction(state, "odd"));
      if (!outcome) throw new Error("outcome");
      expect(buildFeedback({ config, outcome, copy, subject: "S", key: 1 })).toBeNull();
      expect(buildAnnouncement({ config, outcome, copy, subject: "S", key: 1, deltas: [] })).toBe("");
    }
  });

  it("preference: up, down, both and nothing", () => {
    const config = preferenceConfig();
    const mk = (traitDeltas: Outcome["traitDeltas"]): Outcome => ({
      cardId: "p1", actionId: "like", step: 1, correct: null, expected: null, pointsDelta: 0, points: 0, streak: 0,
      traitDeltas, review: false, explanation: null,
    });
    const view = (o: Outcome) => buildFeedback({ config, outcome: o, copy, subject: "Quiet one", key: 1 });
    expect(view(mk([{ trait: "calm", delta: 1 }, { trait: "bold", delta: 0.5 }]))).toMatchObject({
      tone: "good", icon: "up", title: null, text: "Calm and Bold went up.",
    });
    expect(view(mk([{ trait: "calm", delta: -0.5 }]))).toMatchObject({ tone: "bad", icon: "down", text: "Calm went down a little." });
    expect(view(mk([{ trait: "calm", delta: 1 }, { trait: "bold", delta: -1 }]))).toMatchObject({
      tone: "neutral", icon: "up", text: "Calm went up. Bold went down a little.",
    });
    expect(view(mk([{ trait: "calm", delta: 0 }]))).toMatchObject({ tone: "neutral", icon: "none", text: "Nothing changed." });
    expect(view(mk([]))).toMatchObject({ icon: "none", text: "Nothing changed." });
  });

  it("preference announcement carries each changed trait with its percent change", () => {
    const config = preferenceConfig();
    const outcome: Outcome = {
      cardId: "p1", actionId: "like", step: 1, correct: null, expected: null, pointsDelta: 0, points: 0, streak: 0,
      traitDeltas: [], review: false, explanation: null,
    };
    const text = buildAnnouncement({
      config, outcome, copy, subject: "Quiet one", key: 1,
      deltas: [{ trait: "calm", value: 12 }, { trait: "bold", value: -6 }, { trait: "curious", value: 0 }],
    });
    expect(text).toBe("Quiet one: Love it. Calm up 12, Bold down 6 and Curious unchanged.");
    expect(buildAnnouncement({ config, outcome, copy, subject: "Plain one", key: 1, deltas: [] })).toBe("Plain one: Love it. Nothing changed.");
  });

  it("appends the next-card or last-card copy and skips empty parts", () => {
    expect(nextCardAnnouncement(copy, { title: "Number 2" })).toBe("Next: Number 2.");
    expect(nextCardAnnouncement(copy, null)).toBe("That was the last card.");
    expect(composeAnnouncement("", "Next: A.")).toBe("Next: A.");
    expect(composeAnnouncement("One.", "Two.")).toBe("One. Two.");
  });

  it("uses cardSubject when it returns text, else the title (Req 14.8)", () => {
    const card = makeCard("k", { title: "Full title", meta: { short: "Short" } });
    expect(subjectOf(card)).toBe("Full title");
    expect(subjectOf(card, () => "Short")).toBe("Short");
    expect(subjectOf(card, () => "")).toBe("Full title");
  });
});

describe("hintLine (Req 16.2, 12.3)", () => {
  const config = classificationConfig();
  const c = resolveCopy({ config });
  it("shows the first-run sentence before any answer", () => {
    expect(hintLine({ answered: 0, total: 8, position: 1, previewLine: null, copy: c })).toEqual({
      text: config.app.instruction, live: false,
    });
  });
  it("shows the position after the first answer, never past the total", () => {
    expect(hintLine({ answered: 3, total: 8, position: 4, previewLine: null, copy: c }).text).toBe("4 / 8");
    expect(hintLine({ answered: 8, total: 8, position: 9, previewLine: null, copy: c }).text).toBe("8 / 8");
  });
  it("the live preview line wins", () => {
    expect(hintLine({ answered: 0, total: 8, position: 1, previewLine: "Love it: Calm goes up", copy: c })).toEqual({
      text: "Love it: Calm goes up", live: true,
    });
  });
});
