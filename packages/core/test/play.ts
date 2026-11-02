// Shared driver for the group 5 property tests: plays generated action ids against an engine.
import type { SessionState } from "@swiperkit/schema";
import type { Engine, Transition } from "../src/index.js";

export type Trace = { states: SessionState[]; transitions: Transition[] };

/**
 * Starts a session and dispatches each id as an action. In the feedback phase an `advance` event
 * comes first (pause-feedback configs). Rejected events stay in `transitions`; the state is kept.
 * Every state reached, the first one included, is in `states`.
 */
export function play(engine: Engine, seed: number, ids: readonly string[]): Trace {
  let state = engine.createSession({ seed });
  const states: SessionState[] = [state];
  const transitions: Transition[] = [];
  for (const id of ids) {
    if (state.phase === "feedback") {
      const advanced = engine.dispatch(state, { type: "advance" });
      transitions.push(advanced);
      if (advanced.ok) {
        state = advanced.value.state;
        states.push(state);
      }
    }
    const next = engine.dispatch(state, { type: "action", actionId: id });
    transitions.push(next);
    if (next.ok) {
      state = next.value.state;
      states.push(state);
    }
  }
  if (state.phase === "feedback") {
    const advanced = engine.dispatch(state, { type: "advance" });
    transitions.push(advanced);
    if (advanced.ok) states.push(advanced.value.state);
  }
  return { states, transitions };
}
