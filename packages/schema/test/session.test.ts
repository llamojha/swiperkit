import { describe, expect, it } from "vitest";
import { parseSessionSnapshot } from "../src/api.js";
import type { Issue } from "../src/api.js";

type Json = Record<string, unknown>;

function outcome(): Json {
  return {
    cardId: "card-1",
    actionId: "yes",
    step: 1,
    correct: true,
    expected: "yes",
    pointsDelta: 1,
    points: 1,
    streak: 1,
    traitDeltas: [{ trait: "alpha", delta: 0.5 }],
    review: false,
    explanation: null,
  };
}

function state(): Json {
  return {
    format: 1,
    appId: "alpha-app",
    deckId: "alpha-deck",
    seed: 7,
    phase: "feedback",
    queue: ["card-2"],
    current: "card-1",
    answers: [{ cardId: "card-1", actionId: "yes", correct: true }],
    points: 1,
    streak: 1,
    bestStreak: 1,
    tallies: { category: { red: { correct: 1 } } },
    review: [],
    flags: { seen: ["card-1"] },
    profile: { alpha: 0.5 },
    exposure: { alpha: 1 },
    custom: { "my-effect": { n: [1, "a", null] } },
    lastOutcome: outcome(),
  };
}

function snapshot(patch: Json = {}): Json {
  return {
    kind: "swiperkit-session",
    schemaVersion: "0.1.0",
    fingerprint: "0123abcd",
    state: state(),
    ...patch,
  };
}

function failures(input: unknown): Issue[] {
  const result = parseSessionSnapshot(input);
  if (result.ok) throw new Error("expected a failure");
  return result.issues;
}

describe("parseSessionSnapshot (Req 15)", () => {
  it("accepts a full snapshot and returns it unchanged", () => {
    const result = parseSessionSnapshot(snapshot());
    expect(result).toEqual({ ok: true, value: snapshot() });
  });

  it("accepts a fresh state with null current and lastOutcome", () => {
    const fresh = { ...state(), phase: "complete", queue: [], current: null, lastOutcome: null, answers: [] };
    expect(parseSessionSnapshot(snapshot({ state: fresh })).ok).toBe(true);
  });

  it("rejects a wrong kind at ['kind']", () => {
    const issues = failures(snapshot({ kind: "other" }));
    expect(issues.map((i) => i.path)).toEqual([["kind"]]);
  });

  it("rejects an extra top-level key with unrecognized-key", () => {
    const issues = failures(snapshot({ extra: 1 }));
    expect(issues).toMatchObject([{ code: "unrecognized-key", path: ["extra"] }]);
  });

  it("rejects an extra key inside the state and inside the outcome", () => {
    const s = { ...state(), extra: true };
    expect(failures(snapshot({ state: s }))).toMatchObject([{ code: "unrecognized-key", path: ["state", "extra"] }]);
    const o = { ...state(), lastOutcome: { ...outcome(), extra: 1 } };
    expect(failures(snapshot({ state: o }))).toMatchObject([
      { code: "unrecognized-key", path: ["state", "lastOutcome", "extra"] },
    ]);
  });

  it.each([
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["-Infinity", Number.NEGATIVE_INFINITY],
  ])("rejects %s points at ['state', 'points']", (_name, value) => {
    const issues = failures(snapshot({ state: { ...state(), points: value } }));
    expect(issues.map((i) => i.path)).toEqual([["state", "points"]]);
  });

  it("rejects a non-finite number in a nested trait profile and in custom values", () => {
    const profile = failures(snapshot({ state: { ...state(), profile: { alpha: Number.NaN } } }));
    expect(profile.map((i) => i.path)).toEqual([["state", "profile", "alpha"]]);
    const custom = failures(snapshot({ state: { ...state(), custom: { "my-effect": [1, Number.POSITIVE_INFINITY] } } }));
    expect(custom.map((i) => i.path)).toEqual([["state", "custom", "my-effect", 1]]);
  });

  it("rejects a bad fingerprint, format, phase, seed and negative counts", () => {
    expect(failures(snapshot({ fingerprint: "ABCDEF01" })).map((i) => i.path)).toEqual([["fingerprint"]]);
    expect(failures(snapshot({ fingerprint: "0123abc" })).map((i) => i.path)).toEqual([["fingerprint"]]);
    expect(failures(snapshot({ state: { ...state(), format: 2 } })).map((i) => i.path)).toEqual([["state", "format"]]);
    expect(failures(snapshot({ state: { ...state(), phase: "paused" } })).map((i) => i.path)).toEqual([
      ["state", "phase"],
    ]);
    expect(failures(snapshot({ state: { ...state(), seed: 2 ** 32 } })).map((i) => i.path)).toEqual([["state", "seed"]]);
    expect(failures(snapshot({ state: { ...state(), streak: -1 } })).map((i) => i.path)).toEqual([["state", "streak"]]);
    expect(
      failures(snapshot({ state: { ...state(), tallies: { category: { red: { correct: 1.5 } } } } })).map((i) => i.path),
    ).toEqual([["state", "tallies", "category", "red", "correct"]]);
  });

  it("rejects a negative exposure and an outcome step below 1", () => {
    expect(failures(snapshot({ state: { ...state(), exposure: { alpha: -1 } } })).map((i) => i.path)).toEqual([
      ["state", "exposure", "alpha"],
    ]);
    const o = { ...state(), lastOutcome: { ...outcome(), step: 0 } };
    expect(failures(snapshot({ state: o })).map((i) => i.path)).toEqual([["state", "lastOutcome", "step"]]);
  });

  it("rejects an incompatible-shape schemaVersion string", () => {
    expect(failures(snapshot({ schemaVersion: "1" })).map((i) => i.path)).toEqual([["schemaVersion"]]);
  });

  it("returns an issue for non-objects instead of throwing", () => {
    for (const input of [undefined, null, 3, "x", [], () => 1]) {
      expect(parseSessionSnapshot(input).ok).toBe(false);
    }
  });
});
