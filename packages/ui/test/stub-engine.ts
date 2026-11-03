// A typed stub of the swiper-core `Engine` contract, for UI tests until `@swiperkit/core` lands.
// Sequential order only; both modes; pause / inline / end / none timing; `traitScores` with the
// prior (swiper-core design "Trait scores"). `createStubEngine` has the signature of `createEngine`,
// so group 4 swaps the import and nothing else.
import type {
  Action,
  AppConfig,
  Card,
  Effect,
  Engine,
  EngineError,
  EngineInput,
  Outcome,
  Progress,
  Result,
  SessionEvent,
  SessionResult,
  SessionState,
  TraitScore,
  Transition,
} from "../src/contract-stub";

const err = (code: EngineError["code"], message: string): Transition => ({ ok: false, error: { code, message } });
const SNAPSHOT_KIND = "swiperkit-session";
const norm = (n: number): number => (Object.is(n, -0) ? 0 : n);

function resolveTally(card: Card, path: string): unknown {
  let v: unknown = card;
  for (const seg of path.split(".")) {
    if (v === null || typeof v !== "object" || !Object.hasOwn(v, seg)) return undefined;
    v = (v as Record<string, unknown>)[seg];
  }
  return v;
}

function applyEffects(state: SessionState, list: readonly Effect[], card: Card, key: string): SessionState {
  const s: SessionState = structuredClone(state);
  for (const e of list) {
    if ("score" in e) s.points = norm(s.points + e.score);
    else if ("streak" in e) {
      s.streak = e.streak === "increment" ? s.streak + 1 : 0;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
    } else if ("tally" in e) {
      const v = resolveTally(card, e.tally);
      for (const x of Array.isArray(v) ? v : [v]) {
        if (typeof x !== "string" && !(typeof x === "number" && Number.isFinite(x))) continue;
        const byValue = (s.tallies[e.tally] ??= {});
        const counts = (byValue[String(x)] ??= {});
        counts[key] = (counts[key] ?? 0) + 1;
      }
    } else if ("review" in e) {
      if (!s.review.includes(card.id)) s.review.push(card.id);
    } else if ("flag" in e) {
      const ids = (s.flags[e.flag] ??= []);
      if (!ids.includes(card.id)) ids.push(card.id);
    } else if ("traits" in e) {
      // applied below, in declaration order
    }
    // custom effects are not simulated
  }
  return s;
}

export function createStubEngine(input: EngineInput): Result<Engine, EngineError[]> {
  const { config, deck } = input;
  const byId = new Map(deck.cards.map((c) => [c.id, c]));
  const traitDefs = config.traits?.items ?? [];
  const prior = config.traits?.prior ?? 1;
  const total = deck.cards.length;

  const effectList = (actionId: string, correct: boolean | null): { list: Effect[]; key: string } => {
    if (config.mode === "classification") {
      return correct ? { list: config.effects.onCorrect, key: "correct" } : { list: config.effects.onWrong, key: "wrong" };
    }
    return { list: config.effects[actionId] ?? [], key: actionId };
  };

  const selectNext = (s: SessionState): SessionState => {
    const [id, ...rest] = s.queue;
    if (id === undefined) return { ...s, phase: "complete", current: null };
    return { ...s, phase: "answering", current: id, queue: rest };
  };

  const engine: Engine = {
    config,
    deck,
    fingerprint: "00000000",

    createSession({ seed }) {
      const zero = Object.fromEntries(traitDefs.map((t) => [t.id, 0]));
      return selectNext({
        format: 1,
        appId: config.app.id,
        deckId: deck.id,
        seed: seed >>> 0,
        phase: "answering",
        queue: deck.cards.map((c) => c.id),
        current: null,
        answers: [],
        points: 0,
        streak: 0,
        bestStreak: 0,
        tallies: {},
        review: [],
        flags: {},
        profile: { ...zero },
        exposure: { ...zero },
        custom: {},
        lastOutcome: null,
      });
    },

    dispatch(state, event: SessionEvent): Transition {
      if (state.appId !== config.app.id || state.deckId !== deck.id) return err("stale-session", "stale session");
      switch (event.type) {
        case "restart":
          return { ok: true, value: { state: engine.createSession({ seed: event.seed }), outcome: null } };
        case "advance":
          if (state.phase !== "feedback") return err("wrong-phase", "not waiting to advance");
          return { ok: true, value: { state: selectNext(state), outcome: null } };
        case "action": {
          if (state.phase === "complete") return err("session-complete", "session is complete");
          if (state.phase === "feedback") return err("wrong-phase", "waiting to advance");
          if (!config.actions.some((a) => a.id === event.actionId)) return err("unknown-action", "unknown action");
          const card = state.current === null ? undefined : byId.get(state.current);
          if (!card) return err("invalid-event", "no current card");
          if (card.actions && !card.actions.includes(event.actionId)) return err("action-not-allowed", "not allowed");

          const correct = config.mode === "classification" ? event.actionId === card.expected : null;
          const { list, key } = effectList(event.actionId, correct);
          const s = applyEffects(state, list, card, key);

          const hasTraits = list.some((e) => "traits" in e);
          const c = list.reduce((sum, e) => ("traits" in e ? sum + e.traits : sum), 0);
          const traitDeltas: Outcome["traitDeltas"] = [];
          for (const t of traitDefs) {
            const w = card.traits[t.id];
            if (w === undefined) continue;
            s.exposure[t.id] = norm((s.exposure[t.id] ?? 0) + w);
            if (hasTraits) {
              s.profile[t.id] = norm((s.profile[t.id] ?? 0) + c * w);
              traitDeltas.push({ trait: t.id, delta: norm(c * w) });
            }
          }
          const outcome: Outcome = {
            cardId: card.id,
            actionId: event.actionId,
            step: state.answers.length + 1,
            correct,
            expected: config.mode === "classification" ? (card.expected ?? null) : null,
            pointsDelta: norm(s.points - state.points),
            points: s.points,
            streak: s.streak,
            traitDeltas,
            review: list.some((e) => "review" in e),
            explanation: card.explanation ?? null,
          };
          s.answers.push({ cardId: card.id, actionId: event.actionId, correct });
          s.lastOutcome = outcome;
          const next: SessionState = config.feedback.timing === "pause" ? { ...s, phase: "feedback" } : selectNext(s);
          return { ok: true, value: { state: next, outcome } };
        }
        default:
          return err("invalid-event", "unknown event");
      }
    },

    applyAction: (state, actionId) => engine.dispatch(state, { type: "action", actionId }),
    advance: (state) => engine.dispatch(state, { type: "advance" }),
    currentCard: (state) => (state.current === null ? null : (byId.get(state.current) ?? null)),

    availableActions(state): readonly Action[] {
      const card = engine.currentCard(state);
      if (!card || state.phase !== "answering") return [];
      return card.actions ? config.actions.filter((a) => card.actions?.includes(a.id)) : config.actions;
    },

    progress(state): Progress {
      const answered = state.answers.length;
      return {
        answered,
        total,
        position: state.phase === "complete" ? total : Math.min(answered + 1, total),
        fraction: total ? answered / total : 1,
      };
    },

    // Group 4 members: getResult / serialize / restore. Results are minimal until swiper-core lands.
    getResult(state): SessionResult | null {
      if (state.phase !== "complete") return null;
      const answered = state.answers.length;
      const correct = state.answers.filter((a) => a.correct === true).length;
      return {
        answered,
        total,
        sections:
          config.mode === "classification"
            ? [{ kind: "score-summary", points: state.points, correct, wrong: answered - correct, answered, total, accuracy: answered ? correct / answered : 0, bestStreak: state.bestStreak }]
            : [{ kind: "trait-profile", traits: [...engine.traitScores(state)], archetype: { kind: "fallback", traits: [], name: "Balanced" } }],
      };
    },

    serialize: (state) => JSON.stringify({ kind: SNAPSHOT_KIND, fingerprint: engine.fingerprint, state }),

    restore(raw): Result<SessionState> {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return { ok: false, error: { code: "invalid-serialized-state", message: "not json" } };
      }
      const snap = parsed as { kind?: unknown; fingerprint?: unknown; state?: SessionState } | null;
      if (snap === null || typeof snap !== "object" || snap.kind !== SNAPSHOT_KIND || snap.state === undefined) {
        return { ok: false, error: { code: "invalid-serialized-state", message: "not a session" } };
      }
      if (snap.fingerprint !== engine.fingerprint || snap.state.appId !== config.app.id || snap.state.deckId !== deck.id) {
        return { ok: false, error: { code: "stale-session", message: "stale session" } };
      }
      return { ok: true, value: snap.state };
    },

    traitScores(state): readonly TraitScore[] {
      return traitDefs.map((t) => {
        const raw = state.profile[t.id] ?? 0;
        const exposure = state.exposure[t.id] ?? 0;
        const seen = exposure > 0;
        const score = seen ? Math.min(1, Math.max(0, 0.5 + (0.5 * raw) / (exposure + prior))) : 0.5;
        return { trait: t.id, label: t.label, raw, exposure, seen, score, percent: Math.round(100 * score) };
      });
    },
  };
  return { ok: true, value: engine };
}

/** Test helper: the engine, or a thrown error. */
export function mustEngine(config: AppConfig, deck: EngineInput["deck"]): Engine {
  const r = createStubEngine({ config, deck });
  if (!r.ok) throw new Error(r.error.map((e) => e.message).join("; "));
  return r.value;
}

/** Test helper: the new state of an accepted transition, or a thrown error. */
export function must(t: Transition): { state: SessionState; outcome: Outcome | null } {
  if (!t.ok) throw new Error(`${t.error.code}: ${t.error.message}`);
  return t.value;
}
