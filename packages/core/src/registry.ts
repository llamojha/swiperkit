import type { ActionId, AppConfig, Card, CardId, Deck, JsonValue, SessionState } from "@swiperkit/schema";

/**
 * A custom effect. Receives read-only copies of its inputs and returns a JSON value that is
 * stored at `state.custom[name]`. The return value is untrusted and validated (Req 5.4, 14.3).
 */
export type CustomEffect = (
  input: Readonly<{
    prev: JsonValue | undefined;
    card: Card;
    actionId: ActionId;
    correct: boolean | null;
    args: JsonValue | undefined;
    state: SessionState; // state before this transition
  }>,
) => JsonValue;

/** A custom order selector: returns the id of the next card, which must be in `queue`. */
export type CustomSelector = (
  input: Readonly<{
    queue: readonly Card[];
    state: SessionState;
    seed: number;
    step: number; // answers.length
  }>,
) => CardId;

/** A custom result section: returns JSON data for the UI. */
export type CustomResult = (
  input: Readonly<{
    state: SessionState;
    deck: Deck;
    config: AppConfig;
    args: JsonValue | undefined;
  }>,
) => JsonValue;

/** The app's named functions. Looked up only by the names the config refers to (Req 14.2). */
export type Registry = {
  effects?: Readonly<Record<string, CustomEffect>>;
  selectors?: Readonly<Record<string, CustomSelector>>;
  results?: Readonly<Record<string, CustomResult>>;
};

/** Identity helper that keeps the literal registry type. */
export function defineRegistry<const R extends Registry>(registry: R): R {
  return registry;
}
