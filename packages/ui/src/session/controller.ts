import type { CardId, Direction, Outcome, SessionState, TraitScore } from "../contract-stub";

/**
 * Pure screen/state reducer for `<SwipeSession>` (design "Session controller").
 * No React, no storage, no engine calls: callers pass in the states the engine produced.
 */
export type Exit = { cardId: CardId; direction: Direction };

export type UiState =
  | { screen: "loading"; attempt: number }
  | { screen: "error"; attempt: number }
  | { screen: "empty" }
  | { screen: "resume"; state: SessionState }
  | {
      screen: "playing";
      state: SessionState;
      outcome: Outcome | null;
      exit: Exit | null;
      before: readonly TraitScore[] | null;
      finishing: boolean;
    }
  | { screen: "results"; state: SessionState; fresh: boolean }; // fresh = reached in this visit

export type UiEvent =
  /** Mount, or Try again: any screen to loading with the next attempt number. */
  | { type: "load-start" }
  /** A load attempt finished. `attempt` must match the current loading attempt or it is ignored. */
  | { type: "load-failed"; attempt: number }
  | {
      type: "loaded";
      attempt: number;
      cardCount: number;
      /** The state read from storage, if any. */
      stored: SessionState | null;
      /** A brand-new session, used when nothing usable is stored. */
      fresh: SessionState;
    }
  | { type: "keep-going" }
  /** Start over (resume screen) or Play again (results screen), with the new session's state. */
  | { type: "restart"; state: SessionState }
  /** An answer the engine accepted. `exit` is null when the card stays put (pause timing). */
  | { type: "commit"; state: SessionState; outcome: Outcome | null; exit: Exit | null; before: readonly TraitScore[] | null }
  /** The engine rejected the input: nothing changes (the caller reports a diagnostic). */
  | { type: "commit-failed" }
  /** Pause timing: the Next button moved on. `exit` is the answered card flying away, if any. */
  | { type: "advance"; state: SessionState; exit?: Exit | null }
  /** The leaving card finished its animation (or there was none). */
  | { type: "exit-done"; cardId: CardId };

export const initialUiState: UiState = { screen: "loading", attempt: 0 };

function playing(state: SessionState): Extract<UiState, { screen: "playing" }> {
  return { screen: "playing", state, outcome: null, exit: null, before: null, finishing: false };
}

export function uiReducer(ui: UiState, event: UiEvent): UiState {
  switch (event.type) {
    case "load-start":
      return { screen: "loading", attempt: "attempt" in ui ? ui.attempt + 1 : 1 };

    case "load-failed":
      return ui.screen === "loading" && ui.attempt === event.attempt ? { screen: "error", attempt: ui.attempt } : ui;

    case "loaded": {
      if (ui.screen !== "loading" || ui.attempt !== event.attempt) return ui; // stale loader
      if (event.cardCount === 0) return { screen: "empty" };
      const { stored } = event;
      if (stored !== null && stored.phase === "complete") return { screen: "results", state: stored, fresh: false };
      if (stored !== null && stored.answers.length > 0) return { screen: "resume", state: stored };
      return playing(stored ?? event.fresh);
    }

    case "keep-going":
      // A snapshot saved during pause-timing feedback has no outcome in the UI state yet; without it the feedback line
      // and its Next button never render and the player is stuck. The engine keeps the last outcome in the snapshot.
      return ui.screen === "resume" ? { ...playing(ui.state), outcome: ui.state.phase === "feedback" ? ui.state.lastOutcome : null } : ui;

    case "restart":
      return ui.screen === "resume" || ui.screen === "results" ? playing(event.state) : ui;

    case "commit": {
      if (ui.screen !== "playing") return ui;
      // Nothing is flying away, so there is no animation to wait for: go straight to results.
      if (event.state.phase === "complete" && event.exit === null) return { screen: "results", state: event.state, fresh: true };
      return {
        screen: "playing",
        state: event.state,
        outcome: event.outcome,
        exit: event.exit,
        before: event.before,
        finishing: event.state.phase === "complete",
      };
    }

    case "commit-failed":
      return ui;

    case "advance": {
      if (ui.screen !== "playing") return ui;
      if (event.state.phase === "complete" && (event.exit ?? null) === null) return { screen: "results", state: event.state, fresh: true };
      return {
        screen: "playing",
        state: event.state,
        outcome: null,
        exit: event.exit ?? null,
        before: null,
        finishing: event.state.phase === "complete",
      };
    }

    case "exit-done": {
      if (ui.screen !== "playing") return ui;
      const exit = ui.exit !== null && ui.exit.cardId === event.cardId ? null : ui.exit;
      if (ui.finishing && exit === null) return { screen: "results", state: ui.state, fresh: true };
      return exit === ui.exit ? ui : { ...ui, exit };
    }
  }
}
