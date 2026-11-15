"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActionBar } from "../components/ActionBar";
import { CardStack } from "../components/CardStack";
import { Feedback } from "../components/Feedback";
import { Progress } from "../components/Progress";
import { Prompt } from "../components/Prompt";
import { Results } from "../components/Results";
import { StatRow } from "../components/StatRow";
import { StateScreen } from "../components/StateScreen";
import type { Card, Direction, KeyValueStore, Registry } from "../contract-stub";
import { resolveCopy, type CopyFn, type CopyOverrides } from "../copy/copy";
import { computeDeltas, meterDeltasOf, meterTone } from "../views/deltas";
import {
  buildAnnouncement,
  buildFeedback,
  composeAnnouncement,
  nextCardAnnouncement,
  subjectOf,
} from "../views/feedback";
import { hintLine } from "../views/hint";
import { resultsAnnounceVars } from "../views/results";
import { NO_PREVIEW, previewFor } from "../views/preview";
import { buildStats, decorateStats, defaultStats, type StatSpec } from "../views/stats";
import type { AnswerVia, SwipeSlots, SwipeUiEvent } from "./types";
import { useAnnouncer } from "./useAnnouncer";
import { useKeyboard } from "./useKeyboard";
import { useReducedMotion } from "./useReducedMotion";
import { useSessionController, type TransitionInfo } from "./useSessionController";

export type SwipeSessionProps = {
  /** `swiper.config.ts` export; validated with `parseAppConfig`. */
  config: unknown;
  /** `deck.json` value, or a loader (enables the loading screen and Try again). */
  deck: unknown | (() => Promise<unknown>);
  registry?: Registry | undefined;
  /** Default "local". */
  storage?: "local" | "none" | KeyValueStore | undefined;
  /** Default: one random 32-bit seed per new session. */
  seed?: number | undefined;
  /** A `theme.variants` id: sets `data-sk-variant` and variant copy. */
  variant?: string | undefined;
  copy?: CopyOverrides | undefined;
  slots?: SwipeSlots | undefined;
  /**
   * App-owned controls (a variant toggle, a data credit) rendered inside the session as its last row, below the
   * action row, on every screen. Unlike `slots`, which hold components the kit renders with its own props, this is a
   * ready-made node: the app owns its state. It takes only its own height, so the stage shrinks to make room.
   * Default: nothing rendered.
   */
  footer?: ReactNode | undefined;
  stats?: readonly StatSpec[] | undefined;
  exitHref?: string | undefined;
  /** Feedback subject; default `card.title`. */
  cardSubject?: ((card: Card) => string) | undefined;
  onEvent?: ((event: SwipeUiEvent) => void) | undefined;
  className?: string | undefined;
};

type FocusIntent = "keep" | "card" | "action" | null;
const FADE_AFTER_PX = 6;

/** The whole game: one component that takes config, deck, registry and storage (Req 2). */
export function SwipeSession(props: SwipeSessionProps) {
  const { variant, slots, stats: statSpecs, exitHref, cardSubject, className } = props;
  const rootRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const { region, announce } = useAnnouncer();

  const intent = useRef<FocusIntent>(null);
  const lastAction = useRef<string | null>(null);
  const copyRef = useRef<CopyFn>(resolveCopy({}));
  const lastPreviewDirection = useRef<Direction | null>(null);

  const onTransition = useCallback(
    (info: TransitionInfo) => {
      const ctl = engineRef.current;
      if (ctl === null) return;
      const copy = copyRef.current;
      if (info.kind === "advance") {
        if (info.state.ended !== undefined) return; // the ending was announced with the answer
        announce(nextCardAnnouncement(copy, ctl.currentCard(info.state)));
        return;
      }
      const deltas = computeDeltas({
        traits: ctl.config.traits,
        card: info.card,
        before: info.before,
        after: ctl.traitScores(info.state),
      });
      const head = buildAnnouncement({
        config: ctl.config,
        outcome: info.outcome,
        copy,
        subject: subjectOf(info.card, cardSubject),
        key: info.outcome.step,
        deltas,
        ended: info.state.ended,
      });
      // Pause timing announces the next card when Next is pressed.
      // An early end has no next card to announce.
      const tail =
        ctl.config.feedback.timing === "pause" || info.state.ended !== undefined
          ? ""
          : nextCardAnnouncement(copy, ctl.currentCard(info.state));
      announce(composeAnnouncement(head, tail));
    },
    [announce, cardSubject],
  );

  const ctl = useSessionController({
    config: props.config,
    deck: props.deck,
    registry: props.registry,
    storage: props.storage,
    seed: props.seed,
    onEvent: props.onEvent,
    onTransition,
  });
  const { ui, engine } = ctl;
  const engineRef = useRef(engine);
  engineRef.current = engine;

  const copy = useMemo(
    () => resolveCopy({ overrides: props.copy, config: engine?.config, variant }),
    [props.copy, engine, variant],
  );
  copyRef.current = copy;

  // ---- focus ------------------------------------------------------------------------
  const noteFocus = (next: FocusIntent) => {
    const root = rootRef.current;
    intent.current = next === "keep" ? (root?.contains(document.activeElement) ? "keep" : null) : next;
  };

  useEffect(() => {
    const what = intent.current;
    intent.current = null;
    const root = rootRef.current;
    if (what === null || root === null) return;
    const card = () => root.querySelector<HTMLElement>(".sk-card:not(.is-leaving)");
    const active = document.activeElement;
    if (what === "keep") {
      const usable = active instanceof HTMLElement && root.contains(active) && !(active as HTMLButtonElement).disabled;
      if (!usable) card()?.focus();
    } else if (what === "card") {
      card()?.focus();
    } else {
      const used = lastAction.current;
      const buttons = [...root.querySelectorAll<HTMLButtonElement>(".sk-action")].filter((b) => !b.disabled);
      (buttons.find((b) => b.dataset["action"] === used) ?? buttons[0])?.focus();
    }
  }, [ui]);

  // ---- handlers ---------------------------------------------------------------------
  const commit = (actionId: string, via: AnswerVia) => {
    lastAction.current = actionId;
    noteFocus("keep");
    ctl.commit(actionId, via);
  };
  const advance = () => {
    noteFocus("action");
    ctl.advance();
  };
  const keepGoing = () => {
    noteFocus("card");
    ctl.keepGoing();
  };
  const restart = () => {
    noteFocus("card");
    ctl.restart();
  };

  // ---- derived views ----------------------------------------------------------------
  const playing = ui.screen === "playing" ? ui : null;
  const state = playing?.state ?? null;
  const interactive = playing !== null && !playing.finishing && playing.state.phase === "answering";
  const available = engine !== null && state !== null ? engine.availableActions(state) : [];
  const card = engine !== null && state !== null ? engine.currentCard(state) : null;

  useKeyboard({
    enabled: playing !== null,
    phase: state?.phase ?? "complete",
    actions: playing?.finishing ? [] : available,
    onAction: (id) => commit(id, "key"),
    onAdvance: advance,
  });

  // drag state: preview direction and the feedback fade
  const [dragDirection, setDragDirection] = useState<Direction | null>(null);
  const [fadedKey, setFadedKey] = useState<number | null>(null);
  const onDrag = (d: { direction: Direction | null; distance: number }) => {
    setDragDirection(d.direction);
    if (d.distance > FADE_AFTER_PX && playing?.outcome) setFadedKey(playing.outcome.step);
    if (d.direction !== lastPreviewDirection.current) {
      lastPreviewDirection.current = d.direction;
      if (d.direction !== null && engine !== null && card !== null) {
        const action = available.find((a) => a.direction === d.direction);
        const line = action ? previewFor({ config: engine.config, card, action, copy }).line : null;
        if (line !== null) announce(line);
      }
    }
  };

  const preview = useMemo(() => {
    const action = dragDirection !== null ? available.find((a) => a.direction === dragDirection) : undefined;
    if (engine === null || card === null || action === undefined || !interactive) return NO_PREVIEW;
    return previewFor({ config: engine.config, card, action, copy });
  }, [dragDirection, available, engine, card, interactive, copy]);

  const progress = engine !== null && state !== null ? engine.progress(state) : null;
  const answeredCard =
    engine !== null && playing?.outcome ? (engine.deck.cards.find((c) => c.id === playing.outcome?.cardId) ?? null) : null;

  const baseStats = useMemo(() => {
    if (engine === null || state === null || progress === null) return [];
    return buildStats({
      specs: statSpecs ?? defaultStats(engine.config),
      counters: { points: state.points, streak: state.streak, bestStreak: state.bestStreak },
      progress,
      traitScores: engine.traitScores(state),
      meters: engine.config.mode === "meters" ? { config: engine.config.meters, values: state.meters ?? {} } : undefined,
      copy,
    });
  }, [engine, state, progress, statSpecs, copy]);

  // A stat pulses once when its value changes after an answer (Req 11.6).
  const [pulseKeys, setPulseKeys] = useState<Record<string, number>>({});
  const seen = useRef<{ values: Record<string, string>; answered: number } | null>(null);
  useEffect(() => {
    if (state === null) {
      seen.current = null;
      return;
    }
    const values = Object.fromEntries(baseStats.map((s) => [s.id, s.value]));
    const prev = seen.current;
    seen.current = { values, answered: state.answers.length };
    if (prev === null || state.answers.length <= prev.answered) return;
    const changed = baseStats.filter((s) => prev.values[s.id] !== s.value).map((s) => s.id);
    if (changed.length > 0) setPulseKeys((k) => ({ ...k, ...Object.fromEntries(changed.map((id) => [id, (k[id] ?? 0) + 1])) }));
  }, [baseStats, state]);

  const deltas = useMemo(() => {
    if (engine === null || state === null || playing?.outcome == null || playing.before === null || answeredCard === null) return undefined;
    const map = new Map<string, { value: number; key: number; tone?: "good" | "bad" | "muted" }>();
    if (engine.config.mode === "meters") {
      const endWhen = engine.config.meters.endWhen;
      for (const d of meterDeltasOf(playing.outcome)) {
        map.set(d.id, { value: d.value, key: playing.outcome.step, tone: meterTone(endWhen, d.id, d.value) });
      }
      return map;
    }
    for (const d of computeDeltas({
      traits: engine.config.traits,
      card: answeredCard,
      before: playing.before,
      after: engine.traitScores(state),
    })) {
      map.set(d.trait, { value: d.value, key: playing.outcome.step });
    }
    return map;
  }, [engine, state, playing, answeredCard]);

  const stats = decorateStats(baseStats, { preview: preview.marks, deltas, pulseKeys });

  const feedback = useMemo(() => {
    if (engine === null || playing?.outcome == null || answeredCard === null) return null;
    return buildFeedback({
      config: engine.config,
      outcome: playing.outcome,
      copy,
      subject: subjectOf(answeredCard, cardSubject),
      key: playing.outcome.step,
    });
  }, [engine, playing, answeredCard, copy, cardSubject]);

  // results announcement, once when results open after play (Req 15.4)
  const resultsFresh = ui.screen === "results" && ui.fresh;
  useEffect(() => {
    if (!resultsFresh || engine === null) return;
    // An early end was announced with the answer ("The run is over. ..."); a second announcement would replace it
    // before a screen reader reads it. The results heading takes focus and says the rest.
    if (ui.state.ended !== undefined) return;
    const result =
      engine.getResult(ui.state) ?? { answered: ui.state.answers.length, total: engine.progress(ui.state).total, sections: [] };
    announce(copyRef.current("results.announce", resultsAnnounceVars(result)));
    // deliberately keyed on resultsFresh alone: the announcement fires once when results open
  }, [resultsFresh, announce]);

  // ---- screens ----------------------------------------------------------------------
  const rootClass = className ? `sk-session ${className}` : "sk-session";
  let body;
  switch (ui.screen) {
    case "loading":
      body = <StateScreen kind="loading" title={copy("state.loading.title")} body={copy("state.loading.body")} icon={slots?.stateIcon} />;
      break;
    case "error":
      body = (
        <StateScreen kind="error" title={copy("state.error.title")} body={copy("state.error.body")} icon={slots?.stateIcon}>
          <button type="button" className="sk-btn sk-btn--primary" onClick={ctl.retry}>
            {copy("state.error.retry")}
          </button>
        </StateScreen>
      );
      break;
    case "empty":
      body = (
        <StateScreen kind="empty" title={copy("state.empty.title")} body={copy("state.empty.body")} icon={slots?.stateIcon}>
          {exitHref ? (
            <a className="sk-btn sk-btn--plain" href={exitHref}>
              {copy("state.empty.exit")}
            </a>
          ) : null}
        </StateScreen>
      );
      break;
    case "resume":
      body = (
        <StateScreen
          kind="resume"
          title={copy("state.resume.title")}
          body={copy("state.resume.body", {
            answered: ui.state.answers.length,
            total: engine?.progress(ui.state).total ?? 0,
          })}
          icon={slots?.stateIcon}
        >
          <button type="button" className="sk-btn sk-btn--primary" onClick={keepGoing}>
            {copy("state.resume.continue")}
          </button>
          <button type="button" className="sk-btn sk-btn--plain" onClick={restart}>
            {copy("state.resume.restart")}
          </button>
        </StateScreen>
      );
      break;
    case "results":
      if (engine === null) {
        body = null;
        break;
      }
      body = (
        <Results
          result={
            engine.getResult(ui.state) ?? { answered: ui.state.answers.length, total: engine.progress(ui.state).total, sections: [] }
          }
          config={engine.config}
          deck={engine.deck}
          traitScores={engine.traitScores(ui.state)}
          copy={copy}
          slot={slots?.results}
          exitHref={exitHref}
          onRestart={restart}
        />
      );
      break;
    case "playing": {
      if (engine === null || state === null || progress === null) {
        body = null;
        break;
      }
      const position = state.phase === "feedback" ? progress.answered : progress.position;
      const hint = hintLine({ answered: progress.answered, total: progress.total, position, previewLine: preview.line, copy });
      body = (
        <div className="sk-main" data-sk-phase={state.phase === "feedback" ? "feedback" : undefined}>
          <Progress
            answered={progress.answered}
            total={progress.total}
            label={copy("progress.label")}
            valueText={copy("progress.value", { answered: progress.answered, total: progress.total })}
          />
          <StatRow stats={stats} label={copy("stats.label")} icon={slots?.statIcon} reducedMotion={reducedMotion} />
          <Prompt prompt={copy("prompt")} hint={hint.text} live={hint.live} />
          <CardStack
            card={card}
            position={position}
            total={progress.total}
            actions={available}
            interactive={interactive}
            exit={ui.exit}
            reducedMotion={reducedMotion}
            face={slots?.cardFace}
            back={slots?.cardBack}
            cardLabel={(p) => copy("card.label", p)}
            onDrag={onDrag}
            onCommit={(id) => commit(id, "gesture")}
            onExitDone={ctl.exitDone}
          />
          <Feedback
            feedback={feedback}
            fading={feedback !== null && fadedKey === feedback.key}
            whyLabel={copy("feedback.why")}
            next={state.phase === "feedback" ? { label: copy("feedback.next"), onNext: advance } : null}
          />
          <ActionBar
            actions={engine.config.actions}
            available={available.map((a) => a.id)}
            disabled={!interactive}
            sublabel={(a) => {
              const sub = copy(`action.${a.id}.sub`);
              return sub !== "" ? sub : (a.hint ?? null);
            }}
            onAction={(id) => commit(id, "button")}
          />
        </div>
      );
      break;
    }
  }

  return (
    <div ref={rootRef} className={rootClass} data-sk-variant={variant} data-sk-screen={ui.screen}>
      {body}
      {props.footer != null && props.footer !== false ? <div className="sk-footer">{props.footer}</div> : null}
      {region}
    </div>
  );
}
