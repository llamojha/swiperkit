import { describe, expect, it } from "vitest";
import type { SessionState } from "../src/contract-stub";
import { initialUiState, uiReducer, type UiEvent, type UiState } from "../src/session/controller";
import { classificationConfig, classificationDeck, preferenceConfig, preferenceDeck } from "./fixtures";
import { must, mustEngine } from "./stub-engine";

const engine = mustEngine(classificationConfig("inline"), classificationDeck(2));
const fresh = engine.createSession({ seed: 1 });
const afterOne = must(engine.applyAction(fresh, "odd")).state;
const complete = must(engine.applyAction(afterOne, "even")).state;

const run = (events: UiEvent[], from: UiState = initialUiState): UiState => events.reduce(uiReducer, from);
const failedLoad = (attempt = 1): UiEvent => ({ type: "load-failed", attempt });
const loaded = (over: Partial<Extract<UiEvent, { type: "loaded" }>> = {}): UiEvent => ({
  type: "loaded", attempt: 1, cardCount: 2, stored: null, fresh, ...over,
});

describe("load transitions", () => {
  it("mount and Try again go to loading with the next attempt number", () => {
    expect(run([{ type: "load-start" }])).toEqual({ screen: "loading", attempt: 1 });
    expect(run([{ type: "load-start" }, { type: "load-start" }])).toEqual({ screen: "loading", attempt: 2 });
    const errored = run([{ type: "load-start" }, failedLoad()]);
    expect(errored).toEqual({ screen: "error", attempt: 1 });
    expect(uiReducer(errored, { type: "load-start" })).toEqual({ screen: "loading", attempt: 2 });
  });

  it("failed to start shows the error screen", () => {
    expect(run([{ type: "load-start" }, failedLoad()]).screen).toBe("error");
  });

  it("an empty deck shows the empty screen", () => {
    expect(run([{ type: "load-start" }, loaded({ cardCount: 0 })]).screen).toBe("empty");
  });

  it("nothing stored starts playing with the fresh state", () => {
    const ui = run([{ type: "load-start" }, loaded()]);
    expect(ui).toEqual({ screen: "playing", state: fresh, outcome: null, exit: null, before: null, finishing: false });
  });

  it("a stored session with no answers plays the stored state", () => {
    const stored: SessionState = { ...fresh, seed: 99 };
    const ui = run([{ type: "load-start" }, loaded({ stored })]);
    expect(ui.screen === "playing" && ui.state.seed).toBe(99);
  });

  it("a stored session with answers shows the resume screen", () => {
    const ui = run([{ type: "load-start" }, loaded({ stored: afterOne })]);
    expect(ui).toEqual({ screen: "resume", state: afterOne });
  });

  it("a stored complete session opens results as not fresh (so it is not recorded again)", () => {
    const ui = run([{ type: "load-start" }, loaded({ stored: complete })]);
    expect(ui).toEqual({ screen: "results", state: complete, fresh: false });
  });

  it("ignores a stale loader from an older attempt", () => {
    const retrying = run([{ type: "load-start" }, failedLoad(), { type: "load-start" }]);
    expect(uiReducer(retrying, loaded({ attempt: 1 }))).toBe(retrying);
    expect(uiReducer(retrying, loaded({ attempt: 2 })).screen).toBe("playing");
  });

  it("ignores a loader result when not loading", () => {
    const playing = run([{ type: "load-start" }, loaded()]);
    expect(uiReducer(playing, failedLoad())).toBe(playing);
  });
});

describe("resume, restart", () => {
  const resume = run([{ type: "load-start" }, loaded({ stored: afterOne })]);

  it("Keep going continues the stored state", () => {
    const ui = uiReducer(resume, { type: "keep-going" });
    expect(ui).toMatchObject({ screen: "playing", state: afterOne, finishing: false });
  });

  it("Keep going on a saved feedback snapshot restores the outcome, so the feedback and Next show (D4)", () => {
    const pauseEngine = mustEngine(classificationConfig("pause"), classificationDeck(2));
    const answered = must(pauseEngine.applyAction(pauseEngine.createSession({ seed: 1 }), "odd"));
    expect(answered.state.phase).toBe("feedback");
    const saved = run([{ type: "load-start" }, loaded({ stored: answered.state })]);
    const ui = uiReducer(saved, { type: "keep-going" });
    expect(ui).toMatchObject({ screen: "playing", outcome: answered.state.lastOutcome, finishing: false });
    expect(ui.screen === "playing" && ui.outcome).not.toBeNull();
  });

  it("Start over and Play again begin the new state", () => {
    expect(uiReducer(resume, { type: "restart", state: fresh })).toMatchObject({ screen: "playing", state: fresh });
    const results = run([{ type: "load-start" }, loaded({ stored: complete })]);
    expect(uiReducer(results, { type: "restart", state: fresh })).toMatchObject({ screen: "playing", state: fresh });
  });

  it("restart and keep-going do nothing on other screens", () => {
    const playing = run([{ type: "load-start" }, loaded()]);
    expect(uiReducer(playing, { type: "restart", state: fresh })).toBe(playing);
    expect(uiReducer(playing, { type: "keep-going" })).toBe(playing);
  });
});

describe("playing", () => {
  const playing = run([{ type: "load-start" }, loaded()]);

  it("a committed answer updates state, outcome, exit and the trait scores before it", () => {
    const t = must(engine.applyAction(fresh, "odd"));
    const exit = { cardId: "c1", direction: "left" as const };
    const ui = uiReducer(playing, { type: "commit", state: t.state, outcome: t.outcome, exit, before: [] });
    expect(ui).toEqual({ screen: "playing", state: t.state, outcome: t.outcome, exit, before: [], finishing: false });
  });

  it("a failed commit changes nothing", () => {
    expect(uiReducer(playing, { type: "commit-failed" })).toBe(playing);
  });

  it("completing the deck keeps the playing screen until the last fly-off ends", () => {
    const last = must(engine.applyAction(afterOne, "even"));
    const exit = { cardId: "c2", direction: "right" as const };
    const atLast = run([{ type: "load-start" }, loaded({ stored: null, fresh: afterOne })]);
    const finishing = uiReducer(atLast, { type: "commit", state: last.state, outcome: last.outcome, exit, before: null });
    expect(finishing).toMatchObject({ screen: "playing", finishing: true, exit });
    expect(uiReducer(finishing, { type: "exit-done", cardId: "other" })).toBe(finishing);
    expect(uiReducer(finishing, { type: "exit-done", cardId: "c2" })).toEqual({ screen: "results", state: last.state, fresh: true });
  });

  it("pause timing: a commit that leaves the card in place has no exit and no finishing", () => {
    const pauseEngine = mustEngine(classificationConfig("pause"), classificationDeck(2));
    const start = pauseEngine.createSession({ seed: 1 });
    const answered = must(pauseEngine.applyAction(start, "odd"));
    const ui0 = run([{ type: "load-start" }, loaded({ fresh: start })]);
    const ui1 = uiReducer(ui0, { type: "commit", state: answered.state, outcome: answered.outcome, exit: null, before: null });
    expect(ui1).toMatchObject({ screen: "playing", exit: null, finishing: false, outcome: answered.outcome });
  });

  it("a completing commit or advance with nothing flying away goes straight to results", () => {
    const last = must(engine.applyAction(afterOne, "even"));
    const atLast = run([{ type: "load-start" }, loaded({ fresh: afterOne })]);
    expect(uiReducer(atLast, { type: "commit", state: last.state, outcome: last.outcome, exit: null, before: null })).toEqual({
      screen: "results", state: last.state, fresh: true,
    });
    expect(uiReducer(atLast, { type: "advance", state: last.state })).toEqual({ screen: "results", state: last.state, fresh: true });
  });

  it("exit-done clears the leaving card on a normal answer", () => {
    const t = must(engine.applyAction(fresh, "odd"));
    const exit = { cardId: "c1", direction: "left" as const };
    const answered = uiReducer(playing, { type: "commit", state: t.state, outcome: t.outcome, exit, before: null });
    expect(uiReducer(answered, { type: "exit-done", cardId: "c1" })).toMatchObject({ screen: "playing", exit: null, finishing: false });
  });

  it("pause timing: advance clears the outcome, and finishes on the last card", () => {
    const pauseEngine = mustEngine(classificationConfig("pause"), classificationDeck(1));
    const start = pauseEngine.createSession({ seed: 1 });
    const answered = must(pauseEngine.applyAction(start, "odd"));
    expect(answered.state.phase).toBe("feedback");
    const ui0 = run([{ type: "load-start" }, loaded({ fresh: start })]);
    const ui1 = uiReducer(ui0, { type: "commit", state: answered.state, outcome: answered.outcome, exit: { cardId: "c1", direction: "left" }, before: null });
    expect(ui1).toMatchObject({ finishing: false });
    const next = must(pauseEngine.advance(answered.state)).state;
    const ui2 = uiReducer(ui1, { type: "advance", state: next, exit: { cardId: "c1", direction: "left" } });
    expect(ui2).toMatchObject({ screen: "playing", outcome: null, finishing: true });
    expect(uiReducer(ui2, { type: "exit-done", cardId: "c1" }).screen).toBe("results");
  });

  it("commits are ignored outside the playing screen", () => {
    const t = must(engine.applyAction(fresh, "odd"));
    const error = run([{ type: "load-start" }, failedLoad()]);
    const exit = { cardId: "c1", direction: "left" as const };
    expect(uiReducer(error, { type: "commit", state: t.state, outcome: t.outcome, exit, before: null })).toBe(error);
    expect(uiReducer(error, { type: "advance", state: t.state })).toBe(error);
    expect(uiReducer(error, { type: "exit-done", cardId: "c1" })).toBe(error);
  });
});

describe("preference decks go through the same table", () => {
  it("a stored preference session with answers resumes", () => {
    const e = mustEngine(preferenceConfig(), preferenceDeck());
    const s = must(e.applyAction(e.createSession({ seed: 1 }), "like")).state;
    expect(run([{ type: "load-start" }, loaded({ stored: s, fresh: e.createSession({ seed: 1 }), cardCount: 4 })]).screen).toBe("resume");
  });
});
