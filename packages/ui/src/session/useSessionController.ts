"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  parseAppConfig,
  parseDeck,
  type Card,
  type Engine,
  type EngineError,
  type KeyValueStore,
  type Outcome,
  type Registry,
  type Result,
  type SessionState,
  type TraitScore,
} from "../contract-stub";
import { initialUiState, uiReducer, type UiEvent, type UiState } from "./controller";
import { useCorePort } from "./core-port";
import type { AnswerVia, SwipeUiEvent } from "./types";

/** What an accepted transition left behind, handed to the announcer after the render. */
export type TransitionInfo =
  | { kind: "answer"; state: SessionState; outcome: Outcome; before: readonly TraitScore[]; card: Card }
  | { kind: "advance"; state: SessionState };

export type SessionControllerOptions = {
  config: unknown;
  deck: unknown;
  registry?: Registry | undefined;
  storage?: "local" | "none" | KeyValueStore | undefined;
  seed?: number | undefined;
  onEvent?: ((event: SwipeUiEvent) => void) | undefined;
  /** Called after a committed render, between `complete` and `answer` (Req 4.1, 15). */
  onTransition?: ((info: TransitionInfo) => void) | undefined;
};

export type SessionController = {
  ui: UiState;
  engine: Engine | null;
  commit: (actionId: string, via: AnswerVia) => void;
  advance: () => void;
  keepGoing: () => void;
  restart: () => void;
  retry: () => void;
  exitDone: (cardId: string) => void;
};

type Job = TransitionInfo & { via?: AnswerVia };

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const storageError = (e: unknown): EngineError => ({ code: "storage-unavailable", message: message(e) });

function isDevelopment(): boolean {
  return typeof process !== "undefined" && process.env["NODE_ENV"] !== "production";
}

function drawSeed(): number {
  const c = typeof crypto !== "undefined" ? crypto : undefined;
  if (c && typeof c.getRandomValues === "function") return c.getRandomValues(new Uint32Array(1))[0] ?? 0;
  return Math.floor(Math.random() * 0x100000000) >>> 0;
}

/**
 * All effects of `<SwipeSession>`: load (deck loader, parse, engine, store, saved session), the
 * commit path, persistence and `onEvent`. It renders nothing. The screen logic itself is the pure
 * reducer in `controller.ts`. `config` and `deck` are read once (Req 2.9).
 */
export function useSessionController(options: SessionControllerOptions): SessionController {
  const port = useCorePort();
  const initial = useRef({ config: options.config, deck: options.deck });
  const latest = useRef(options);
  latest.current = options;
  const portRef = useRef(port);
  portRef.current = port;

  const [ui, setUi] = useState<UiState>(initialUiState);
  const uiRef = useRef<UiState>(initialUiState);
  const engineRef = useRef<Engine | null>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const storeRef = useRef<KeyValueStore | null>(null);
  const attemptRef = useRef(0);
  const pending = useRef<Job[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  const send = useCallback((event: UiEvent) => {
    uiRef.current = uiReducer(uiRef.current, event);
    setUi(uiRef.current);
  }, []);

  const emit = useCallback((event: SwipeUiEvent) => latest.current.onEvent?.(event), []);
  const diagnostic = useCallback((error: EngineError) => emit({ type: "diagnostic", error }), [emit]);
  const check = useCallback(
    (r: Result<unknown>) => {
      if (!r.ok) diagnostic(r.error);
    },
    [diagnostic],
  );
  const guarded = useCallback(
    (run: () => Result<void>) => {
      try {
        check(run());
      } catch (e) {
        diagnostic(storageError(e));
      }
    },
    [check, diagnostic],
  );

  // ---- load ------------------------------------------------------------------------
  useEffect(() => {
    const attempt = ++attemptRef.current;
    send({ type: "load-start" });
    let cancelled = false;
    const stale = () => cancelled || attemptRef.current !== attempt;

    const fail = (errors: Extract<SwipeUiEvent, { type: "error" }>["errors"]) => {
      send({ type: "load-failed", attempt });
      emit({ type: "error", errors });
      if (isDevelopment()) console.error("[swiperkit] the session could not start:", errors);
    };

    const selectStore = (): KeyValueStore => {
      const p = portRef.current;
      const wanted = latest.current.storage;
      if (wanted === "none") return p.createMemoryStore();
      if (wanted !== undefined && wanted !== "local") return wanted;
      try {
        return p.createWebStore(window.localStorage);
      } catch {
        return p.createMemoryStore();
      }
    };

    void (async () => {
      const cfg = parseAppConfig(initial.current.config);
      if (!cfg.ok) return fail(cfg.issues);

      let raw: unknown;
      try {
        const d = initial.current.deck;
        raw = typeof d === "function" ? await (d as () => Promise<unknown>)() : d;
      } catch (e) {
        if (stale()) return;
        return fail([{ code: "deck-load-failed", message: message(e) }]);
      }
      if (stale()) return;

      const deck = parseDeck(raw);
      if (!deck.ok) return fail(deck.issues);

      const created = portRef.current.createEngine({
        config: cfg.value,
        deck: deck.value,
        ...(latest.current.registry !== undefined ? { registry: latest.current.registry } : {}),
        onDiagnostic: diagnostic,
      });
      if (!created.ok) return fail(created.error);
      const eng = created.value;

      const store = (storeRef.current ??= selectStore());
      let stored: SessionState | null = null;
      try {
        const loaded = portRef.current.loadSession(store, eng, diagnostic);
        if (loaded.ok) stored = loaded.value;
        else diagnostic(loaded.error);
      } catch (e) {
        diagnostic(storageError(e));
      }

      const seed = latest.current.seed ?? drawSeed();
      const fresh = eng.createSession({ seed });
      engineRef.current = eng;
      setEngine(eng);
      send({ type: "loaded", attempt, cardCount: deck.value.cards.length, stored, fresh });

      const now = uiRef.current;
      if (now.screen === "playing") {
        emit({ type: "session-start", resumed: stored !== null && stored.answers.length > 0, seed: now.state.seed });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadKey, send, emit, diagnostic]);

  // ---- after a committed render: save, record, complete, announce, answer ------------
  useEffect(() => {
    const jobs = pending.current.splice(0);
    const eng = engineRef.current;
    const store = storeRef.current;
    if (eng === null || store === null) return;
    for (const job of jobs) {
      guarded(() => portRef.current.saveSession(store, eng, job.state));
      if (job.state.phase === "complete") {
        guarded(() => portRef.current.recordCompleted(store, eng, job.state, Date.now()));
        const result = eng.getResult(job.state);
        if (result !== null) emit({ type: "complete", result });
      }
      latest.current.onTransition?.(job);
      if (job.kind === "answer" && job.via !== undefined) emit({ type: "answer", outcome: job.outcome, via: job.via });
    }
  }, [ui, guarded, emit]);

  // ---- handlers --------------------------------------------------------------------
  const commit = useCallback(
    (actionId: string, via: AnswerVia) => {
      const cur = uiRef.current;
      const eng = engineRef.current;
      if (cur.screen !== "playing" || eng === null || cur.finishing || cur.state.phase !== "answering") return;
      const card = eng.currentCard(cur.state);
      if (card === null) return;
      const before = eng.traitScores(cur.state);
      const t = eng.applyAction(cur.state, actionId);
      if (!t.ok) {
        send({ type: "commit-failed" });
        diagnostic(t.error);
        return;
      }
      const { state, outcome } = t.value;
      const direction = eng.config.actions.find((a) => a.id === actionId)?.direction ?? "left";
      // Pause timing keeps the answered card in place until Next.
      const exit = state.phase === "feedback" ? null : { cardId: card.id, direction };
      send({ type: "commit", state, outcome, exit, before });
      if (outcome !== null) pending.current.push({ kind: "answer", state, outcome, before, card, via });
      else pending.current.push({ kind: "advance", state });
    },
    [send, diagnostic],
  );

  const advance = useCallback(() => {
    const cur = uiRef.current;
    const eng = engineRef.current;
    if (cur.screen !== "playing" || eng === null || cur.state.phase !== "feedback") return;
    const card = eng.currentCard(cur.state);
    const t = eng.advance(cur.state);
    if (!t.ok) {
      send({ type: "commit-failed" });
      diagnostic(t.error);
      return;
    }
    const actionId = cur.outcome?.actionId ?? cur.state.lastOutcome?.actionId;
    const direction = eng.config.actions.find((a) => a.id === actionId)?.direction ?? "left";
    send({ type: "advance", state: t.value.state, exit: card ? { cardId: card.id, direction } : null });
    pending.current.push({ kind: "advance", state: t.value.state });
  }, [send, diagnostic]);

  const keepGoing = useCallback(() => {
    const cur = uiRef.current;
    if (cur.screen !== "resume") return;
    send({ type: "keep-going" });
    emit({ type: "session-start", resumed: true, seed: cur.state.seed });
  }, [send, emit]);

  const restart = useCallback(() => {
    const cur = uiRef.current;
    const eng = engineRef.current;
    const store = storeRef.current;
    if ((cur.screen !== "resume" && cur.screen !== "results") || eng === null || store === null) return;
    guarded(() => portRef.current.clearSession(store, eng));
    const seed = latest.current.seed ?? drawSeed();
    send({ type: "restart", state: eng.createSession({ seed }) });
    emit({ type: "restart", seed });
  }, [send, emit, guarded]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);
  const exitDone = useCallback((cardId: string) => send({ type: "exit-done", cardId }), [send]);

  return { ui, engine, commit, advance, keepGoing, restart, retry, exitDone };
}
