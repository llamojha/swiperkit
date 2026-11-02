/**
 * The one place the UI imports contract types from (and the only file that imports an
 * `@swiperkit/*` package).
 *
 * - Schema types and the two parse functions are REAL: they come from `@swiperkit/schema`.
 * - `Result` and `EngineError` are REAL: they come from `@swiperkit/core`.
 * - Everything engine-shaped below (`Engine`, `SessionState`, `Outcome`, `SessionResult`,
 *   `Registry`, the key-value store) is still a TEMPORARY MIRROR of `.kiro/specs/swiper-core/design.md`.
 *   Task 4.9 replaces each mirror with `export type { ... } from "@swiperkit/core"` once
 *   core groups C2 (engine) and C5 (persistence) are merged, and nothing else changes.
 */

// ---- real: schema ------------------------------------------------------------------
export { parseAppConfig, parseDeck } from "@swiperkit/schema";
export type {
  Action,
  ActionId,
  AppConfig,
  Card,
  CardId,
  ClassificationConfig,
  Deck,
  Direction,
  Effect,
  Issue,
  JsonPrimitive,
  JsonValue,
  PreferenceConfig,
  TraitDef,
  TraitId,
  Traits,
} from "@swiperkit/schema";

// ---- real: core result types -------------------------------------------------------
export type { EngineError, EngineErrorCode, Result } from "@swiperkit/core";

import type { Action, ActionId, AppConfig, Card, CardId, Deck, JsonValue, TraitId } from "@swiperkit/schema";
import type { EngineError, Result } from "@swiperkit/core";

export type FeedbackTiming = AppConfig["feedback"]["timing"];

// ---- mirror: session state (swiper-schema design "Session snapshot") ---------------
export type Outcome = {
  cardId: CardId;
  actionId: ActionId;
  step: number;
  correct: boolean | null;
  expected: ActionId | null;
  pointsDelta: number;
  points: number;
  streak: number;
  traitDeltas: { trait: TraitId; delta: number }[];
  review: boolean;
  explanation: string | null;
};

export type SessionState = {
  format: 1;
  appId: string;
  deckId: string;
  seed: number;
  phase: "answering" | "feedback" | "complete";
  queue: CardId[];
  current: CardId | null;
  answers: { cardId: CardId; actionId: ActionId; correct: boolean | null }[];
  points: number;
  streak: number;
  bestStreak: number;
  tallies: Record<string, Record<string, Record<string, number>>>;
  review: CardId[];
  flags: Record<string, CardId[]>;
  profile: Record<TraitId, number>;
  exposure: Record<TraitId, number>;
  custom: Record<string, JsonValue>;
  lastOutcome: Outcome | null;
};

// ---- mirror: core engine API (swiper-core design "Public API") ---------------------
export type SessionEvent =
  | { type: "action"; actionId: string }
  | { type: "advance" }
  | { type: "restart"; seed: number };
export type Transition = Result<{ state: SessionState; outcome: Outcome | null }>;
export type Progress = { answered: number; total: number; position: number; fraction: number };
export type TraitScore = {
  trait: TraitId;
  label: string;
  raw: number;
  exposure: number;
  seen: boolean;
  score: number;
  percent: number;
};

export type Archetype = { kind: "single" | "blend" | "fallback"; traits: TraitId[]; name: string };
export type ResultSection =
  | { kind: "score-summary"; points: number; correct: number; wrong: number; answered: number; total: number; accuracy: number; bestStreak: number }
  | { kind: "category-breakdown"; by: string; categories: { key: string; correct: number; review: number }[]; strong: string[]; toReview: string[]; reviewCards: CardId[] }
  | { kind: "trait-profile"; traits: TraitScore[]; archetype: Archetype }
  | { kind: "recommend"; items: { id: CardId; title: string; match: number; percent: number }[] }
  | { kind: "custom"; name: string; data: JsonValue | null; error?: EngineError };
export type SessionResult = { answered: number; total: number; sections: ResultSection[] };

export type CustomEffect = (input: Readonly<{ prev: JsonValue | undefined; card: Card; actionId: ActionId; correct: boolean | null; args: JsonValue | undefined; state: SessionState }>) => JsonValue;
export type CustomSelector = (input: Readonly<{ queue: readonly Card[]; state: SessionState; seed: number; step: number }>) => CardId;
export type CustomResult = (input: Readonly<{ state: SessionState; deck: Deck; config: AppConfig; args: JsonValue | undefined }>) => JsonValue;
export type Registry = {
  effects?: Readonly<Record<string, CustomEffect>>;
  selectors?: Readonly<Record<string, CustomSelector>>;
  results?: Readonly<Record<string, CustomResult>>;
};

export interface Engine {
  readonly config: AppConfig;
  readonly deck: Deck;
  readonly fingerprint: string;
  createSession(opts: { seed: number }): SessionState;
  dispatch(state: SessionState, event: SessionEvent): Transition;
  applyAction(state: SessionState, actionId: string): Transition;
  advance(state: SessionState): Transition;
  currentCard(state: SessionState): Card | null;
  availableActions(state: SessionState): readonly Action[];
  progress(state: SessionState): Progress;
  traitScores(state: SessionState): readonly TraitScore[];
  getResult(state: SessionState): SessionResult | null;
  serialize(state: SessionState): string;
  restore(raw: string): Result<SessionState>;
}

export interface EngineInput {
  config: AppConfig;
  deck: Deck;
  registry?: Registry | undefined;
  onDiagnostic?: ((d: EngineError) => void) | undefined;
}

// ---- mirror: persistence (swiper-core design "persist.ts") -------------------------
export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}
export type StorageLike = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
};
