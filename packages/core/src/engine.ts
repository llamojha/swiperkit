import {
  SCHEMA_VERSION,
  checkDeckAgainstConfig,
  collectFunctionRefs,
  parseSessionSnapshot,
  stringifyCanonical,
} from "@swiperkit/schema";
import type {
  Action,
  ActionId,
  AppConfig,
  Card,
  Deck,
  JsonValue,
  Outcome,
  SessionState,
} from "@swiperkit/schema";
import { applyEffects } from "./effects.js";
import { applyMeterStep, endedBy, replay } from "./meters.js";
import { readOwn } from "./own.js";
import { createOrder } from "./order.js";
import { deckFingerprint } from "./persist.js";
import type { Registry } from "./registry.js";
import { err, ok } from "./result.js";
import type { EngineError, Result } from "./result.js";
import { computeResult } from "./results.js";
import type { SessionResult } from "./results.js";
import { traitScores as computeTraitScores } from "./scores.js";
import type { TraitScore } from "./scores.js";

export type SessionEvent =
  | { type: "action"; actionId: string }
  | { type: "advance" }
  | { type: "restart"; seed: number };

export type Transition = Result<{ state: SessionState; outcome: Outcome | null }>;

export type Progress = { answered: number; total: number; position: number; fraction: number };

export interface EngineInput {
  config: AppConfig; // parsed by parseAppConfig
  deck: Deck; // parsed by parseDeck
  registry?: Registry;
  /** Non-fatal reports (for example an invalid custom selection). */
  onDiagnostic?: (d: EngineError) => void;
}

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
  /** `null` until the session is complete (Req 11.1). */
  getResult(state: SessionState): SessionResult | null;
  /** Snapshot JSON with sorted keys and the deck fingerprint (Req 12.1). */
  serialize(state: SessionState): string;
  /** Validates untrusted text and returns the state it holds (Req 12.2-12.4). */
  restore(raw: string): Result<SessionState>;
}

type Kind = "effect" | "selector" | "result";

/** Function names the config refers to that the registry does not provide (Req 1.3). */
function missingFunctions(config: AppConfig, registry: Registry): EngineError[] {
  const refs = collectFunctionRefs(config);
  const groups: [Kind, string[], Readonly<Record<string, unknown>> | undefined][] = [
    ["effect", refs.effects, registry.effects],
    ["selector", refs.selectors, registry.selectors],
    ["result", refs.results, registry.results],
  ];
  return groups.flatMap(([kind, names, table]) =>
    names
      .filter((name) => table === undefined || typeof readOwn(table, name) !== "function")
      .map((name): EngineError => ({
        code: "unknown-function",
        message: `The config uses the custom ${kind} "${name}", but the registry does not define it.`,
        details: { kind, name },
      })),
  );
}

const fail = (code: EngineError["code"], message: string): { ok: false; error: EngineError } =>
  err({ code, message });

/**
 * Validates the deck against the config and the registry against the config once, then returns an
 * immutable engine. `config`, `deck` and `registry` are never mutated (Req 1.4).
 */
export function createEngine(input: EngineInput): Result<Engine, EngineError[]> {
  const { config, deck } = input;
  const registry: Registry = input.registry ?? {};

  const errors: EngineError[] = [
    ...checkDeckAgainstConfig(deck, config).map(
      (issue): EngineError => ({
        code: "deck-config-mismatch",
        message: issue.message,
        path: [...issue.path],
        details: { issue: issue.code },
      }),
    ),
    ...missingFunctions(config, registry),
  ];
  if (errors.length > 0) return err(errors);

  const cardById = new Map<string, Card>(deck.cards.map((card) => [card.id, card]));
  const declaredActions: readonly ActionId[] = config.actions.map((a) => a.id);
  const declaredSet = new Set<string>(declaredActions);
  const traitIds = (config.traits?.items ?? []).map((t) => t.id);
  const fingerprint = deckFingerprint(deck);

  const order = createOrder({ config, deck, registry, onDiagnostic: input.onDiagnostic });
  const pick = order.pick;

  /**
   * Moves to the next card, or to `complete` when the queue is empty or a meter ended the run
   * (design `selectNext`). An early end keeps the unanswered cards in `queue`.
   */
  const selectNext = (state: SessionState): SessionState => {
    if (state.ended !== undefined) return { ...state, phase: "complete", current: null };
    const id = pick(state);
    if (id === undefined) return { ...state, phase: "complete", current: null };
    const index = state.queue.indexOf(id);
    const queue = state.queue.filter((_, i) => i !== index);
    return { ...state, phase: "answering", current: id, queue };
  };

  const createSession = ({ seed }: { seed: number }): SessionState => {
    const zeros = (): Record<string, number> => Object.fromEntries(traitIds.map((t) => [t, 0]));
    return selectNext({
      format: 1,
      appId: config.app.id,
      deckId: deck.id,
      seed: seed >>> 0,
      phase: "answering",
      queue: order.baseOrder(seed >>> 0),
      current: null,
      answers: [],
      points: 0,
      streak: 0,
      bestStreak: 0,
      tallies: {},
      review: [],
      flags: {},
      profile: zeros(),
      exposure: zeros(),
      custom: {},
      lastOutcome: null,
      ...(config.mode === "meters"
        ? { meters: Object.fromEntries(config.meters.items.map((m) => [m.id, m.start])) }
        : {}),
    });
  };

  const currentCard = (state: SessionState): Card | null =>
    state.current === null ? null : (cardById.get(state.current) ?? null);

  const availableActions = (state: SessionState): readonly Action[] => {
    if (state.phase !== "answering") return [];
    const card = currentCard(state);
    if (card === null) return [];
    const allowed = card.actions ?? declaredActions;
    return config.actions.filter((a) => allowed.includes(a.id));
  };

  const progress = (state: SessionState): Progress => {
    const answered = state.answers.length;
    const total = deck.cards.length;
    return {
      answered,
      total,
      position: state.phase === "complete" ? total : Math.min(answered + 1, total),
      fraction: total > 0 ? answered / total : 1,
    };
  };

  const traitScores = (state: SessionState): readonly TraitScore[] => computeTraitScores(config, state);

  const getResult = (state: SessionState): SessionResult | null =>
    state.phase !== "complete" || state.appId !== config.app.id || state.deckId !== deck.id
      ? null
      : computeResult({ config, deck, registry, state, scores: traitScores(state) });

  const applyAction = (state: SessionState, actionId: unknown): Transition => {
    if (typeof actionId !== "string") return fail("invalid-event", "An action event needs an actionId string.");
    if (state.phase === "complete") return fail("session-complete", "The session is complete.");
    if (state.phase === "feedback") return fail("wrong-phase", "Advance past the feedback before the next action.");
    const card = currentCard(state);
    if (card === null) return fail("stale-session", "The session names a card that is not in this deck.");
    if (!declaredSet.has(actionId)) return fail("unknown-action", `"${actionId}" is not a declared action.`);
    if (!(card.actions ?? declaredActions).includes(actionId)) {
      return fail("action-not-allowed", `"${actionId}" is not allowed on card "${card.id}".`);
    }

    const classification = config.mode === "classification";
    const correct = classification ? actionId === card.expected : null;
    const list =
      config.mode === "classification"
        ? correct
          ? config.effects.onCorrect
          : config.effects.onWrong
        : (readOwn(config.effects, actionId) ?? []);
    const key = classification ? (correct ? "correct" : "wrong") : actionId;

    const applied = applyEffects(state, list, { card, actionId, correct, key, traits: traitIds, registry });
    if (!applied.ok) return applied;
    const { state: after, pointsDelta, traitDeltas, review } = applied.value;

    // Meter step after the effects (meters mode only): clamp, then the end check.
    const meterStep =
      config.mode === "meters" ? applyMeterStep(config, state.meters ?? {}, card, actionId) : undefined;
    const ended = config.mode === "meters" && meterStep !== undefined ? endedBy(config, meterStep.meters) : null;

    const outcome: Outcome = {
      cardId: card.id,
      actionId,
      step: state.answers.length + 1,
      correct,
      expected: classification ? (card.expected ?? null) : null,
      pointsDelta,
      points: after.points,
      streak: after.streak,
      traitDeltas,
      review,
      explanation: meterStep === undefined ? (card.explanation ?? null) : null,
      ...(meterStep === undefined ? {} : { meterDeltas: meterStep.deltas }),
    };
    const answered: SessionState = {
      ...after,
      answers: [...state.answers, { cardId: card.id, actionId, correct }],
      lastOutcome: outcome,
      ...(meterStep === undefined ? {} : { meters: meterStep.meters }),
      ...(ended === null ? {} : { ended }),
    };
    const next: SessionState =
      config.feedback.timing === "pause" ? { ...answered, phase: "feedback" } : selectNext(answered);
    return ok({ state: next, outcome });
  };

  const advance = (state: SessionState): Transition => {
    if (state.phase !== "feedback") return fail("wrong-phase", "There is no feedback to advance past.");
    return ok({ state: selectNext(state), outcome: null });
  };

  const dispatch = (state: SessionState, event: SessionEvent): Transition => {
    if (state.appId !== config.app.id || state.deckId !== deck.id) {
      return fail("stale-session", "The session belongs to another app or deck.");
    }
    const e = event as { type?: unknown; actionId?: unknown; seed?: unknown } | null;
    switch (e?.type) {
      case "restart":
        return typeof e.seed === "number" && Number.isFinite(e.seed)
          ? ok({ state: createSession({ seed: e.seed }), outcome: null })
          : fail("invalid-event", "A restart event needs a finite numeric seed.");
      case "advance":
        return advance(state);
      case "action":
        return applyAction(state, e.actionId);
      default:
        return fail("invalid-event", "Unknown event type.");
    }
  };

  const serialize = (state: SessionState): string =>
    stringifyCanonical({
      kind: "swiperkit-session",
      schemaVersion: SCHEMA_VERSION,
      fingerprint,
      state,
    } as unknown as JsonValue);

  /** Structural checks on a schema-valid state: ids, partition, phase and current (Req 2.3, 12.2). */
  const checkState = (state: SessionState): string | null => {
    const answered = state.answers.map((a) => a.cardId);
    const pending = state.phase === "answering" && state.current !== null ? [state.current] : [];
    const placed = [...answered, ...pending, ...state.queue];
    const unknown = [...placed, ...state.review, ...Object.values(state.flags).flat()].find(
      (id) => !cardById.has(id),
    );
    if (unknown !== undefined) return `The snapshot names card "${unknown}", which is not in this deck.`;
    if (new Set(placed).size !== placed.length || placed.length !== cardById.size) {
      return "The snapshot's answers, current card and queue do not cover each deck card exactly once.";
    }
    const badAction = state.answers.find((a) => !declaredSet.has(a.actionId));
    if (badAction !== undefined) return `The snapshot answers with undeclared action "${badAction.actionId}".`;
    // An early end keeps the unanswered cards in the queue (meters mode).
    if (state.phase === "complete" && (state.current !== null || (state.queue.length > 0 && state.ended === undefined))) {
      return "A complete snapshot must have no current card and an empty queue.";
    }
    if (state.phase === "answering" && state.current === null) return "An answering snapshot needs a current card.";
    if (state.phase === "feedback") {
      if (config.feedback.timing !== "pause") return "A feedback snapshot needs pause feedback timing.";
      if (state.current === null || state.current !== state.answers.at(-1)?.cardId) {
        return "A feedback snapshot's current card must be the last answered card.";
      }
    }
    const sameKeys = (record: Readonly<Record<string, number>>): boolean =>
      Object.keys(record).length === traitIds.length && traitIds.every((t) => Object.hasOwn(record, t));
    if (!sameKeys(state.profile) || !sameKeys(state.exposure)) {
      return "The snapshot's trait profile does not match the declared traits.";
    }
    return config.mode === "meters" ? checkMeters(config, state) : checkNoMeters(state);
  };

  /** Other modes never write the meters fields (Req 7.6). */
  const checkNoMeters = (state: SessionState): string | null =>
    state.meters !== undefined || state.ended !== undefined || state.lastOutcome?.meterDeltas !== undefined
      ? "The snapshot has meters, but this app does not use them."
      : null;

  /** Meters mode: the stored bars must equal the replay and `ended` must match the last answer (Req 7.5). */
  const checkMeters = (cfg: Extract<AppConfig, { mode: "meters" }>, state: SessionState): string | null => {
    if (state.lastOutcome?.meterDeltas === undefined && state.lastOutcome !== null) {
      return "The snapshot's last outcome has no meter changes.";
    }
    const { meters, steps } = replay(cfg, cardById, state.answers);
    const stored = state.meters;
    if (stored === undefined) return "The snapshot has no meters.";
    const same =
      Object.keys(stored).length === cfg.meters.items.length &&
      cfg.meters.items.every((m) => Object.hasOwn(stored, m.id) && stored[m.id] === meters[m.id]);
    if (!same) return "The snapshot's meters do not match its answers.";
    if (cfg.meters.items.some((m) => (stored[m.id] as number) < m.min || (stored[m.id] as number) > m.max)) {
      return "The snapshot has a meter outside its range.";
    }
    if (steps.slice(0, -1).some((s) => s.ended !== null)) return "The snapshot has an answer after the run ended.";
    const last = steps.at(-1)?.ended ?? null;
    const ended = state.ended ?? null;
    if (last?.meter !== ended?.meter || last?.side !== ended?.side) {
      return "The snapshot's ending does not match its last answer.";
    }
    if (ended !== null && state.phase === "answering") return "An ended snapshot cannot be answering.";
    return null;
  };

  const restore = (raw: string): Result<SessionState> => {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return fail("invalid-serialized-state", "The saved session is not valid JSON.");
    }
    const parsed = parseSessionSnapshot(json);
    if (!parsed.ok) {
      const version = parsed.issues.find((i) => i.code === "unsupported-schema-version");
      return version !== undefined
        ? fail("unsupported-schema-version", version.message)
        : fail("invalid-serialized-state", parsed.issues[0]?.message ?? "The saved session is invalid.");
    }
    const { fingerprint: saved, state } = parsed.value;
    if (saved !== fingerprint) return fail("stale-session", "The saved session was made for another deck build.");
    if (state.appId !== config.app.id || state.deckId !== deck.id) {
      return fail("stale-session", "The saved session belongs to another app or deck.");
    }
    const problem = checkState(state);
    return problem === null ? ok(state) : fail("invalid-serialized-state", problem);
  };

  const engine: Engine = {
    config,
    deck,
    fingerprint,
    createSession,
    dispatch,
    applyAction: (state, actionId) => dispatch(state, { type: "action", actionId }),
    advance: (state) => dispatch(state, { type: "advance" }),
    currentCard,
    availableActions,
    progress,
    traitScores,
    getResult,
    serialize,
    restore,
  };
  return ok(engine);
}
