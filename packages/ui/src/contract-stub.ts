/**
 * TEMPORARY MIRROR of the approved contract. Delete when group 4 swaps in the real packages.
 *
 * Until `@swiperkit/schema` and `@swiperkit/core` exist, this is the one place that
 * re-declares the types the UI reads. Each type mirrors a signature in
 * `.kiro/specs/swiper-schema/design.md` or `.kiro/specs/swiper-core/design.md`.
 * Only the fields the UI reads are listed for `AppConfig`; the real type has more.
 *
 * Rule: every other module imports contract types from "./contract-stub" (or a relative
 * path to it) and nowhere else. Group 4 replaces this file's body with
 * `export type { ... } from "@swiperkit/schema"` / `"@swiperkit/core"` and nothing else changes.
 */

// ---- schema: primitives -------------------------------------------------------------
export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [k: string]: JsonValue };
export type ActionId = string;
export type TraitId = string;
export type CardId = string;
export type Direction = "left" | "right" | "up" | "down";

// ---- schema: actions, effects, cards, deck -----------------------------------------
export type Action = {
  id: ActionId;
  label: string;
  direction: Direction;
  key: string;
  hint?: string | undefined;
};

export type Effect =
  | { score: number }
  | { streak: "increment" | "reset" }
  | { tally: string }
  | { review: true }
  | { traits: number }
  | { flag: string }
  | { custom: string; args?: JsonValue | undefined };

export type Card = {
  id: CardId;
  title: string;
  description?: string | undefined;
  explanation?: string | undefined;
  image?: { src: string; alt: string } | undefined;
  glyph?: string | undefined;
  category?: string | undefined;
  tags: string[];
  traits: Record<TraitId, number>;
  meta: Record<string, JsonPrimitive>;
  expected?: ActionId | undefined;
  actions?: ActionId[] | undefined;
  source: { dataset: string; id: string; url?: string | undefined };
};

export type Deck = { id: string; cards: Card[] };

// ---- schema: app config (subset the UI reads) --------------------------------------
export type TraitDef = { id: TraitId; label: string; description?: string | undefined };
export type Traits = { prior: number; items: TraitDef[] };
export type FeedbackTiming = "pause" | "inline" | "end" | "none";

type ConfigBase = {
  app: { id: string; name: string; instruction: string; description?: string | undefined };
  actions: Action[];
  feedback: { timing: FeedbackTiming };
  copy?: Record<string, string> | undefined;
  theme: { id: string; variants?: { id: string; label: string }[] | undefined };
};
export type ClassificationConfig = ConfigBase & {
  mode: "classification";
  traits?: Traits | undefined;
  effects: { onCorrect: Effect[]; onWrong: Effect[] };
};
export type PreferenceConfig = ConfigBase & {
  mode: "preference";
  traits: Traits;
  effects: Record<ActionId, Effect[]>;
};
export type AppConfig = ClassificationConfig | PreferenceConfig;

// ---- schema: session state ---------------------------------------------------------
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

// ---- core: engine API (groups 1-3 use the subset below) ----------------------------
export type EngineErrorCode =
  | "deck-config-mismatch" | "unknown-function"
  | "unknown-action" | "action-not-allowed" | "wrong-phase" | "session-complete" | "invalid-event"
  | "custom-function-failed" | "invalid-selection"
  | "invalid-serialized-state" | "stale-session" | "unsupported-schema-version"
  | "storage-unavailable";
export type EngineError = { code: EngineErrorCode; message: string; path?: (string | number)[]; details?: JsonValue };
export type Result<T, E = EngineError> = { ok: true; value: T } | { ok: false; error: E };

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
}

export interface EngineInput {
  config: AppConfig;
  deck: Deck;
  onDiagnostic?: ((d: EngineError) => void) | undefined;
}
