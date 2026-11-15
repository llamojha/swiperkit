# Design: swiper-ui

Implements the shared swipe skeleton from the approved design (`docs/design/README.md`, `docs/design/flows.md`, `docs/design/poc/swipe.js`) as React 19 client components in `@swiperkit/ui`. Engine types and functions come from `@swiperkit/core` (swiper-core design, "Public API"); config, deck and card types from `@swiperkit/schema`. The props below are the UI's public contract.

## Overview

```text
app page ("use client")                                     @swiperkit/ui
  config, deck, registry, slots ──► <SwipeSession> ──► useSessionController
                                                           │ parseAppConfig, parseDeck, createEngine
                                                           │ store (local / memory / injected), seed
                                                           │ loadSession → screen
                                                           ▼
             screen: loading │ error │ empty │ resume │ playing │ results
                                                           │
playing:  <Progress> <StatRow> prompt + faint line <CardStack><Card/></CardStack> <Feedback> <ActionBar>
             ▲            ▲                 ▲               │ gesture / button / key
             │            │                 │               ▼
             └── views derived from engine: progress, traitScores, availableActions, outcome
                                                           │ engine.applyAction(state, id)  (sync, same handler)
                                                           ▼
                           new state → render → effects: saveSession, announce, deltas, fly-off/flip-in
```

- One source of truth: the engine's `SessionState`. Components are presentational and get derived views as props; only `<SwipeSession>` holds state.
- Commit is synchronous: the handler dispatches, React renders the next card, and the leaving card animates in a separate layer. Nothing waits on storage or animation (Req 8.1, 8.6).
- Browser APIs (`localStorage`, `matchMedia`, `crypto`) are read in effects after mount (Req 1.4). The server prerender and the first client render both show the loading screen, so hydration matches.

### Next.js usage (for the App Builder)

`registry`, slots and `onEvent` are functions and components, which cannot cross a Server → Client Component boundary. The app's `app/page.tsx` therefore starts with `"use client"` (or renders one small client file) that imports `swiper.config.ts`, `deck.json`, the registry and slots, and renders `<SwipeSession>`. The page still prerenders statically. Styles: `import "@swiperkit/ui/styles.css"` and the app's `theme.css` in `app/layout.tsx`.

## File layout

```text
packages/ui/
  package.json           exports ".", "./styles.css", "./tokens.css"; peer react/react-dom ^19
  tsconfig.json          jsx: react-jsx; references ../schema, ../core
  src/
    index.ts             "use client"; public re-exports only
    session/
      SwipeSession.tsx   the wired component (Req 2–4)
      controller.ts      pure screen/state reducer: load results, commits, restart (unit-tested)
      useSessionController.ts  effects: load, store, seed, save, recordCompleted
      useReducedMotion.ts
      useAnnouncer.tsx   one live region + announce(text)
      useKeyboard.ts     document keydown map (Req 10)
    views/
      stats.ts           StatSpec → StatView (values, sentences, fills)
      preview.ts         trait preview marks + line (Req 12)
      deltas.ts          percent deltas between traitScores (Req 13)
      feedback.ts        Outcome → FeedbackView + announcement (Req 14, 15)
    gesture/
      math.ts            pure drag maths (Req 6, 7)
      usePointerDrag.ts  Pointer Events binding
      motion.ts          fly-off, spring-back, flip-in via element.animate with fallback
    components/
      CardStack.tsx  Card.tsx  ActionBar.tsx  KeyCap.tsx  StatRow.tsx  Feedback.tsx
      Progress.tsx   Results.tsx  ResultSections.tsx  StateScreen.tsx  ThemeVariantToggle.tsx
    copy/
      defaults.ts        defaultCopy
      copy.ts            resolveCopy, formatCopy, joinList
    styles/
      swiperkit.css      structure only; reads tokens; reduced-motion block
    tokens/              owned by the Designer (crew.md)
      tokens.css         neutral defaults for every token below
  test/
    stub-engine.ts       typed stub of the core Engine contract (until core lands)
    fixtures.ts          domain-free configs and decks (alpha, beta, ...)
    *.test.ts(x)
```

## Public API

```ts
// session/SwipeSession.tsx
export type SwipeSessionProps = {
  config: unknown;                                   // swiper.config.ts export; validated with parseAppConfig
  deck: unknown | (() => Promise<unknown>);          // deck.json value, or a loader (enables loading + Try again)
  registry?: Registry;                               // named custom effects, selectors, results
  storage?: "local" | "none" | KeyValueStore;        // default "local"
  seed?: number;                                     // default: crypto.getRandomValues per new session
  variant?: string;                                  // a theme.variants id; sets data-sk-variant (state hook, no tokens) and variant copy
  copy?: CopyOverrides;                              // highest-precedence copy
  slots?: SwipeSlots;
  footer?: SwipeFooter;                              // extension point: last row of .sk-session on every screen (Req 22.6); renders nothing when unset
  stats?: readonly StatSpec[];                       // default derived from mode (Req 11.2)
  exitHref?: string;                                 // link on results and empty screens
  cardSubject?: (card: Card) => string;              // feedback subject; default card.title (Req 14.8, U2)
  onEvent?: (event: SwipeUiEvent) => void;
  className?: string;
};
export function SwipeSession(props: SwipeSessionProps): JSX.Element;

// SwipeFooter: the exact type follows the existing slot pattern (settled by the UI mate on
// crew/ui/footer-slot). It is optional, carries no session props and is not part of SwipeSlots.
export type SwipeSlots = {
  cardFace?: ComponentType<CardFaceProps>;
  cardBack?: ComponentType<Record<string, never>>;
  statIcon?: ComponentType<StatIconProps>;
  results?: ComponentType<ResultsSlotProps>;
  stateIcon?: ComponentType<{ kind: "loading" | "empty" | "error" | "resume" }>;
};
export type CardFaceProps = { card: Card; position: number; total: number };
export type StatIconProps = { stat: StatView };
export type ResultsSlotProps = {
  result: SessionResult; config: AppConfig; deck: Deck;
  traitScores: readonly TraitScore[]; copy: CopyFn;
};

export type StatSpec =
  | { kind: "points" | "streak" | "best-streak" | "remaining" | "answered" }
  | { kind: "trait"; trait: TraitId };

export type SwipeUiEvent =
  | { type: "session-start"; resumed: boolean; seed: number }
  | { type: "answer"; outcome: Outcome; via: "gesture" | "button" | "key" }
  | { type: "complete"; result: SessionResult }
  | { type: "restart"; seed: number }
  | { type: "error"; errors: readonly (Issue | EngineError | { code: "deck-load-failed"; message: string })[] }
  | { type: "diagnostic"; error: EngineError };

// views
export type Direction = "left" | "right" | "up" | "down";
export type StatView = {
  id: string;                                        // "points", "streak", ..., or the trait id
  kind: StatSpec["kind"];
  label: string;                                     // visible text label
  value: string;                                     // visible value: "3", "62%", "--"
  sentence: string;                                  // screen-reader sentence
  fill: number | null;                               // 0..1 gauge fill for traits, null otherwise
  seen: boolean;
  preview: { direction: "up" | "down"; strength: 1 | 2 | 3 } | null;
  dimmed: boolean;                                   // a preview is active and this stat is not marked
  delta: { value: number; key: number } | null;      // key changes per answer to restart the fade
  pulseKey: number;                                  // changes when the value changes
};
export type FeedbackView = {
  tone: "good" | "bad" | "neutral";
  icon: "check" | "cross" | "up" | "down" | "none";
  subject: string;                                   // cardSubject(card) || card.title (Req 14.8)
  title: string | null;                              // "Correct." / "Not quite." (classification)
  text: string;
  why: string | null;                                // outcome.explanation
  key: number;                                       // changes per answer
};

// components (presentational; <SwipeSession> composes them)
export type CardStackProps = {
  card: Card | null; position: number; total: number;
  actions: readonly Action[];                        // available on this card
  interactive: boolean;                              // phase answering and screen playing
  exit: { cardId: CardId; direction: Direction } | null; // set when a card was just answered
  reducedMotion: boolean;
  face?: ComponentType<CardFaceProps>; back?: ComponentType<Record<string, never>>;
  cardLabel: (p: { position: number; total: number; title: string }) => string;
  onDrag: (d: { direction: Direction | null; distance: number }) => void;
  onCommit: (actionId: ActionId) => void;
  onExitDone?: (cardId: CardId) => void;
};
export type CardProps = {
  card: Card; position: number; total: number; label: string;
  actions: readonly Action[];
  pill: { direction: Direction; opacity: number } | null;
  face?: ComponentType<CardFaceProps>; back?: ComponentType<Record<string, never>>;
};
export type ActionBarProps = {
  actions: readonly Action[];                        // all declared actions
  available: readonly ActionId[];
  disabled: boolean;
  sublabel: (action: Action) => string | null;
  onAction: (actionId: ActionId) => void;
};
export type StatRowProps = { stats: readonly StatView[]; label: string; icon?: ComponentType<StatIconProps>; reducedMotion: boolean };
export type FeedbackProps = {
  feedback: FeedbackView | null; fading: boolean;
  whyLabel: string;
  next: { label: string; onNext: () => void } | null; // pause timing only
};
export type ResultsProps = {
  result: SessionResult; config: AppConfig; deck: Deck; traitScores: readonly TraitScore[];
  copy: CopyFn; slot?: ComponentType<ResultsSlotProps>;
  onRestart: () => void; exitHref?: string;
};
export type ProgressProps = { answered: number; total: number; label: string; valueText: string };
export type ThemeVariantToggleProps = { label: string; pressed: boolean; onPressedChange: (pressed: boolean) => void; icon?: ReactNode };

export function CardStack(p: CardStackProps): JSX.Element;
export function Card(p: CardProps): JSX.Element;
export function ActionBar(p: ActionBarProps): JSX.Element;
export function StatRow(p: StatRowProps): JSX.Element;
export function Feedback(p: FeedbackProps): JSX.Element;
export function Results(p: ResultsProps): JSX.Element;
export function Progress(p: ProgressProps): JSX.Element;
export function ThemeVariantToggle(p: ThemeVariantToggleProps): JSX.Element;

// copy
export type CopyKey = keyof typeof defaultCopy;
export type CopyOverrides = Partial<Record<CopyKey | `action.${string}.sub` | `variants.${string}.${string}`, string>>;
export type CopyFn = (key: CopyKey | `action.${string}.sub`, vars?: Readonly<Record<string, string | number>>) => string;
export const defaultCopy: Readonly<Record<string, string>>;
export function formatCopy(template: string, vars?: Readonly<Record<string, string | number>>): string;

export const DELTA_HOLD_MS = 1700;
```

Exports are exactly these names (N1). Hooks, controller and view helpers stay internal until an app needs them; a new export is a contract change through the Spec Architect.

## Session controller

`controller.ts` is a pure reducer over `UiState`, so the screen logic is tested without React:

```ts
type UiState =
  | { screen: "loading"; attempt: number }
  | { screen: "error"; attempt: number }
  | { screen: "empty" }
  | { screen: "resume"; state: SessionState }
  | { screen: "playing"; state: SessionState; outcome: Outcome | null; exit: { cardId: CardId; direction: Direction } | null;
      before: readonly TraitScore[] | null; finishing: boolean }
  | { screen: "results"; state: SessionState; fresh: boolean };   // fresh = reached in this visit
```

| Event | From | To |
|---|---|---|
| mount / Try again | any | `loading` (attempt + 1) |
| loaded: issues or engine errors | `loading` | `error` |
| loaded: `deck.cards.length === 0` | `loading` | `empty` |
| loaded: stored `complete` | `loading` | `results` (`fresh: false`, no `recordCompleted`) |
| loaded: stored with answers | `loading` | `resume` |
| loaded: nothing stored / stored with 0 answers | `loading` | `playing` (new or stored state) |
| Keep going | `resume` | `playing` |
| Start over / Play again | `resume`, `results` | `playing` (`clearSession`, new seed, `createSession`) |
| commit ok, not complete | `playing` | `playing` (new state, outcome, exit, before) |
| commit ok, complete | `playing` | `playing` with `finishing: true`, then `results` (`fresh: true`) after the last fly-off |
| commit error | `playing` | unchanged, diagnostic |
| advance (pause) | `playing` | `playing` |

Effects after a committed render, in order: `saveSession`; on completion `recordCompleted(…, Date.now())` once and `onEvent(complete)`; announcement; `onEvent(answer)`. A late-resolving loader from an older attempt is ignored (the attempt number does not match).

## Gesture model

`gesture/math.ts` (pure):

```ts
export type DragInput = { dx: number; dy: number; width: number; height: number; tiltMax: number; reduced: boolean;
                          directions: ReadonlySet<Direction> };      // directions of available actions
export type DragFrame = {
  direction: Direction | null;          // after the 10px dead zone and only if declared
  distance: number;                     // raw offset along the direction axis (>= 0)
  threshold: number;                    // max(70, 0.28 × width) horizontal, max(70, 0.28 × height) vertical
  armed: boolean;                       // distance >= threshold
  translate: { x: number; y: number };  // horizontal axis: (dx, dy × 0.25); vertical axis: (dx × 0.25, dy)
  rotate: number;                       // reduced ? 0 : clamp(dx / (width / 2), -1, 1) × tiltMax (deg)
  pillOpacity: number;                  // min(1, distance / threshold × 2.5); 0 without direction
};
export function dragFrame(i: DragInput): DragFrame;
export function clampToViewport(translateX: number, pillRect: { left: number; right: number }, viewportWidth: number, margin?: 12): number;
export function isTap(totalMovement: number): boolean;        // < 6px
export function releaseOutcome(f: DragFrame): { commit: Direction } | { springBack: true };
```

- Axis: horizontal when `|dx| >= |dy|`, else vertical. A drag toward an undeclared direction still moves the card (it feels physical) but shows no pill and always springs back.
- Viewport clamp: after placing the card, measure the visible pill; if it crosses `viewport − 12px` (or `12px`), shift the visual `translate.x` back by the overflow, up to three passes as in the PoC. The commit uses the raw `distance`, so the threshold never changes (Req 7.3).
- `usePointerDrag` binds `pointerdown` (primary only, `setPointerCapture`), `pointermove` (rAF-throttled `dragFrame`, inline `transform`), `pointerup` (`releaseOutcome`) and `pointercancel` / `lostpointercapture` (spring back).
- `touch-action`: `pan-y` without vertical actions, `none` with them (Req 6.7). The card element is `user-select: none` and `-webkit-user-drag: none`.

Motion (`gesture/motion.ts`), each with a no-`animate` fallback that applies the end state (Req 8.5):

| Motion | Keyframes | Duration / easing tokens | Reduced motion |
|---|---|---|---|
| Fly-off | from current transform to `translate(dir × 1.3 × size) rotate(dir × 1.6 × tilt)`, opacity 1 → 0 | `--sk-motion-fly`, `--sk-motion-ease-fly` | opacity 1 → 0 over 160ms |
| Spring-back | current → `none` | `--sk-motion-return`, `--sk-motion-ease-return` | instant |
| Flip-in | `perspective(3200px) rotateY(180deg)` → `rotateY(0)` (3200px, not 900px: the near edge of a close perspective grew over the hint line during the flip; the stage top margin below adds the rest of the clearance) | `--sk-motion-flip` | none |
| Pulse | scale 1 → 1.15 → 1 on the stat icon (CSS class) | `--sk-motion-pulse` | none |
| Feedback fade | opacity → 0 | 160ms (design) | 160ms fade kept (not motion) |

Durations are read once per animation with `getComputedStyle(root).getPropertyValue(token)`; `ms` and `s` units are both accepted.

## Views

**Stats** (`views/stats.ts`). Defaults (Req 11.2): classification `points`, `streak`, `remaining`; preference one `trait` per declared trait.

| Kind | Value | Label copy | Sentence copy |
|---|---|---|---|
| `points` | `state.points` | `stat.points.label` | `stat.points.sentence` |
| `streak` | `state.streak` | `stat.streak.label` | `stat.streak.sentence` |
| `best-streak` | `state.bestStreak` | `stat.bestStreak.label` | `stat.bestStreak.sentence` |
| `remaining` | `total − answered` | `stat.remaining.label` | `stat.remaining.sentence` |
| `answered` | `answered` | `stat.answered.label` | `stat.answered.sentence` |
| `trait` | `{percent}%` or `--` | trait `label` from config | `stat.trait.sentence` / `stat.trait.unseen.sentence` |

**Preview** (`views/preview.ts`, preference only, Req 12): `c = Σ e.traits over config.effects[actionId]` (custom effects are not previewed; they may change anything); for each declared `t` with `card.traits[t] > 0` and `c ≠ 0`: `{ direction: c > 0 ? "up" : "down", strength: w <= 1/3 ? 1 : w <= 2/3 ? 2 : 3 }`. Line: `preview.up` / `preview.down` with `{action}` = action label and `{traits}` = labels joined, sorted by weight desc then declaration order.

**Deltas** (`views/deltas.ts`, Req 13): for each trait on the answered card, `after.percent − before.percent`, where an unseen `before` counts as 50. `before` is `engine.traitScores(prevState)` taken in the commit handler.

**Feedback and announcement** (`views/feedback.ts`, Req 14, 15):

| Mode | Line | Announcement |
|---|---|---|
| classification, correct | check, `feedback.correct`, `feedback.answer` with `{answer}` = expected label | `announce.correct` (+ `announce.why` when explained) |
| classification, wrong | cross, `feedback.wrong`, `feedback.answer` | `announce.wrong` (+ `announce.why`) |
| preference, some up | up triangle, `feedback.up` with `{traits}` | `announce.preference` with `{changes}` = joined `announce.change.*` per carried trait |
| preference, some down | down triangle, `feedback.down` | same |
| preference, nothing moved | no icon, `feedback.none` | same with `announce.change.none` |

Both up and down (only possible with custom effects) render `feedback.up` then `feedback.down` in one line. Then `announce.next` with the next card's title, or `announce.last`.

## Copy keys

Placeholders in braces. Defaults are domain-free; apps override in `config.copy` (keys must match `^[a-z][a-zA-Z0-9.-]*$`, swiper-schema Req 11.4).

| Key | Default | Placeholders |
|---|---|---|
| `prompt` | (empty: line hidden) | |
| `hint.first` | `config.app.instruction` | |
| `hint.position` | `{position} / {total}` | position, total |
| `list.and` | `and` | |
| `progress.label` | `Cards finished` | |
| `progress.value` | `{answered} of {total} cards finished` | answered, total |
| `card.label` | `Card {position} of {total}: {title}` | position, total, title |
| `stats.label` | `Your progress` | |
| `stat.points.label` / `.sentence` | `Score` / `Score: {value}` | value |
| `stat.streak.label` / `.sentence` | `Streak` / `Streak: {value} in a row` | value |
| `stat.bestStreak.label` / `.sentence` | `Best` / `Best streak: {value} in a row` | value |
| `stat.remaining.label` / `.sentence` | `Left` / `Cards left: {value}` | value |
| `stat.answered.label` / `.sentence` | `Done` / `Cards answered: {value}` | value |
| `stat.trait.sentence` | `{label}: {percent} percent. 50 percent is neutral.` | label, percent |
| `stat.trait.unseen.sentence` | `{label}: not seen yet.` | label |
| `preview.up` / `preview.down` | `{action}: {traits} go up` / `{action}: {traits} go down` | action, traits |
| `feedback.correct` / `feedback.wrong` | `Correct` / `Not quite` | |
| `feedback.answer` | `It is {answer}.` | answer |
| `feedback.up` / `feedback.down` / `feedback.none` | `{traits} went up.` / `{traits} went down a little.` / `Nothing changed.` | traits |
| `feedback.why` / `feedback.next` | `Why?` / `Next` | |
| `announce.correct` | `{card}: correct. {card} is {answer}. Score {points}. Streak {streak} in a row.` | card, answer, points, streak |
| `announce.wrong` | `{card}: not quite. {card} is {answer}. Score {points}.` | card, answer, points |
| `announce.why` | `Press the Why button to hear why.` | |
| `announce.preference` | `{card}: {action}. {changes}.` | card, action, changes |
| `announce.change.up` / `.down` / `.none` | `{trait} up {delta}` / `{trait} down {delta}` / `{trait} unchanged` | trait, delta |
| `announce.next` / `announce.last` | `Next: {card}.` / `That was the last card.` | card |
| `results.title` | `Results` | |
| `results.announce` | `Results are ready.` | answered, total; correct, points (with a `score-summary` section); archetype (with a `trait-profile` section) |
| `results.restart` / `results.exit` | `Play again` / `All games` | |
| `results.score.title` | `Your score` | |
| `results.score.value` | `{correct} / {answered}` | correct, answered |
| `results.score.caption` | `Cards answered right.` | |
| `results.score.high` / `.mid` / `.low` | `Great sorting!` / `Nice work!` / `Let us look at the tricky ones.` (accuracy ≥ 0.8 / ≥ 0.5 / below) | |
| `results.score.streak` | `Longest streak: {bestStreak} in a row.` | bestStreak |
| `results.review.title` | `Review these` | |
| `results.review.item` | `{card} is {answer}` | card, answer |
| `results.review.empty` | `Nothing to review. Perfect round!` | |
| `results.profile.eyebrow` | `Your type` | |
| `results.traits.title` / `.note` | `Your traits` / `Each starts at 50%, which is neutral.` | |
| `results.trait.unseen` | `not seen yet` | |
| `stat.meter.sentence` | `{label}: {value} of {max}.` | label, value, min, max |
| `stat.meter.risk.min` / `.max` / `.both` | `The run ends if it reaches {min}.` / `... {max}.` / `... {min} or {max}.` | min, max |
| `feedback.meters.up` / `.down` | `{traits} rose.` / `{traits} fell.` | traits |
| `meters.limit.min` / `.max` | `lowest point` / `highest point` | |
| `announce.ended` | `The run is over. {label} reached its {limit}.` | label, limit |
| `results.meters.title` | `Where you ended up` | |
| `results.meters.finished` | `You reached the last card.` | |
| `results.meters.ended` | `The run ended early. {label} reached its {limit}.` | label, limit |
| `results.meters.end.<id>.<min or max>` | (none; looked up first when present) | label, limit |
| `results.meters.row` | `{label}: {value}, started at {start}, range {min} to {max}.` | label, value, start, min, max |
| `results.lessons.title` | `Lessons learned` | |
| `results.lessons.item` | `{card}: you chose {action}.` | card, action |
| `results.lessons.moved` | `{label} {delta}` (delta is signed) | label, delta |
| `results.lessons.stopper` / `.empty` | `This choice ended the run.` / `No lessons were written for your choices.` | |
| `results.recommend.title` | `You may enjoy` | |
| `results.recommend.match` | `{percent}% match` | percent |
| `results.recommend.note` | `Match is the average of your trait scores, weighted by how strongly each item has that trait.` | |
| `state.loading.title` / `.body` | `Loading` / `Getting the cards ready.` | |
| `state.error.title` / `.body` / `.retry` | `Something went wrong` / `The cards could not be loaded. Please try again.` / `Try again` | |
| `state.empty.title` / `.body` / `.exit` | `No cards here yet` / `This game has no cards to play. Pick another one.` / `Back` | |
| `state.resume.title` / `.body` | `Welcome back` / `You have answered {answered} of {total} cards.` | answered, total |
| `state.resume.continue` / `.restart` | `Keep going` / `Start over` | |
| `action.<id>.sub` | (none; falls back to `action.hint`) | |

`feedback.correct` and `feedback.wrong` carry no full stop: the view adds it after the title (`.sk-fb-title::after`, Req 14.2), so an app override must not end with one either. `results.announce` placeholders are filled by `resultsAnnounceVars(result)` in `views/results.ts`: `answered` and `total` always; `correct` and `points` from the first `score-summary` section; `archetype` from the first `trait-profile` section's `archetype.name`. A variable whose section is absent is left out and `formatCopy` renders it as empty text (Req 15.4).

Resolution (Req 21.2): `props.copy[k] ?? config.copy["variants.<variant>." + k] ?? config.copy[k] ?? defaultCopy[k]`. The Haunted copy map of the PoC becomes `config.copy["variants.haunted.prompt"]` and so on, with no schema change.

## Theme tokens

Components and `styles/swiperkit.css` read only these custom properties (design README "Shared token list"). Values live in `src/tokens/tokens.css` (Designer, neutral defaults), `src/tokens/haunted.css` (Haunted palette) and each app's `theme.css`. Theme CSS scopes the Haunted variant on `data-theme-variant="haunted"`, set by the app shell on the app root so it also covers the footer toggle and data credit. `SwipeSession` sets `data-sk-variant` on its own root only as a state hook for variant copy and tests; no stylesheet selects on it.

| Group | Tokens |
|---|---|
| Colour pairs | `--sk-color-bg` / `--sk-color-text`, `--sk-color-muted` (on bg), `--sk-color-surface` / `--sk-color-on-surface`, `--sk-color-surface-muted` (on surface), `--sk-color-accent` / `--sk-color-on-accent` |
| Semantic | `--sk-color-good`, `--sk-color-bad` (text and icons on bg and surface), `--sk-color-track`, `--sk-color-wash`, `--sk-color-focus` |
| Type | `--sk-font`, `--sk-leading`, `--sk-weight-title`, `--sk-caps`, `--sk-text-xs`, `--sk-text-sm`, `--sk-text-base`, `--sk-text-lg`, `--sk-text-xl`, `--sk-text-2xl`, `--sk-text-3xl` |
| Shape and space | `--sk-space-unit`, `--sk-radius-card`, `--sk-shadow-card`, `--sk-card-ratio`, `--sk-card-max`, `--sk-app-width`, `--sk-stats-gap` |
| Motion | `--sk-motion-fly`, `--sk-motion-ease-fly`, `--sk-motion-return`, `--sk-motion-ease-return`, `--sk-motion-flip`, `--sk-motion-pulse`, `--sk-motion-feedback`, `--sk-tilt-max` |

Usage map (Req 20.4):

| Element | Background | Foreground |
|---|---|---|
| Session root, buttons, stat row, feedback | `bg` | `text`, `muted` for sublabels and the faint line |
| Card | `surface` + `--sk-shadow-card` | `on-surface`, `surface-muted` |
| Choice pill | `on-surface` | `surface` (the PoC's "card colour on ink" pair) |
| Primary button (Play again, Keep going, Try again) | `accent` | `on-accent` |
| Gauge | `track` empty, `accent` fill | |
| Right / wrong icon and words, preview arrows, deltas | | `good` / `bad` (`muted` for `0`) |
| Art wash | `wash` (decorative) | |
| Focus ring | | `focus` |

Fixed structural sizes that are not theme decisions stay literal in CSS: 1px hairlines, the 2px progress line, the 2px / 3px focus ring, 44px minimum targets, the 12px viewport margin. The static test bans colour literals only.

## States and screens

| Screen | Role | Focus on enter | Content |
|---|---|---|---|
| loading | `status` | none | flat placeholder block, `state.loading.*`; opacity "breathing" only without reduced motion |
| error | `alert` | heading | `state.error.*`, Try again |
| empty | `status` | heading | `state.empty.*`, exit link when `exitHref` |
| resume | `status` | heading | `state.resume.*`, Keep going (primary), Start over (plain) |
| playing | none | none on first load; card group after Keep going | progress, stats, prompt, faint line, stack, feedback slot, action bar |
| results | none | results heading (`tabIndex=-1`) | sections, Play again, exit link |

## Layout

```text
.sk-session   max-width var(--sk-app-width); min-height 100dvh (playing: height 100dvh); grid rows:
  auto  .sk-progress   2px line
  auto  .sk-stats      flex row, gap var(--sk-stats-gap); wraps to rows of 3 below 360px when > 4 stats
  auto  .sk-prompt     one line, --sk-text-lg, --sk-weight-title
  auto  .sk-hint       one line, --sk-text-xs, muted (first-run / position / live preview)
  1fr   .sk-stage      container-type: size; top margin --sk-space-2; floor 50 units (30 in the feedback pause); card width = min(--sk-card-max, 100cqw, 100cqh / --sk-card-ratio)
  auto  .sk-feedback   min-height 3.4 lines of --sk-text-sm (2.4 below 640px height); shrinks when the stage needs room
  auto  .sk-actions    two (or up to four) columns, buttons min 44 × 44; three actions: repeat(3, minmax(0, 1fr))
  auto  .sk-footer     only when `footer` is set; last row on every screen, its own height (Req 22.6)
```

The stage taking the remaining height is what keeps everything above the fold at 390 × 844 and 320 × 568 (design README "Above the fold").

**Card sizing.** The card is sized from the stage's percentage height, not `cqh`: `height: min(100%, calc(100cqw * var(--sk-card-ratio)), calc(var(--sk-card-max) * var(--sk-card-ratio)))` with `aspect-ratio: 1 / var(--sk-card-ratio)`, so the width follows from the ratio. `cqh` must not size the card because in Chromium a `container-type: size` box whose height comes only from flex growth gives `cqh = 0` to its children, which rendered the card at 0 × 0 in every app (fixed in `d6807e2`, `packages/ui/src/styles/swiperkit.css`). `cqw` is safe because the stage width is definite. Card content still uses `cqh` units to scale with the card, because `.sk-front` is its own size container with a definite height from the card. `.sk-stat` takes an equal share of the stat row (`flex: 1 1 0; min-width: 0`).

**Footer.** When `footer` is set, `.sk-footer` is the last child of `.sk-session` on every screen (loading, error, empty, resume, playing, results). It takes only its own height, so the stage gives up that height and the page stays one viewport tall. It follows `.sk-actions` in the DOM, so the action buttons keep their tab order and the footer's controls come after them. When `footer` is unset nothing is rendered, not even an empty element. App shells use it for the variant toggle and the data credit.

**One viewport tall.** While `data-sk-screen="playing"`, `.sk-session` is `height: 100dvh` (other screens keep `min-height`). The stage and the feedback slot share what the chrome leaves instead of growing the page. Fixes: feedback with a long answer line or Why? text pushed Next below the fold and the page scrolled (`421cc39`, `d51e2c0`).

**Stage floor.** `.sk-stage` has `min-height: 50 × --sk-space-unit` (the card stays at half its largest size, 160 × 200 at 320 wide). During the pause feedback the card cannot be answered, so `.sk-main` carries `data-sk-phase="feedback"` (set from `state.phase`) and the floor drops to 30 units, giving the answer line room; it returns with the next card. Inline feedback keeps 50, because the next card is already answerable. Fix: at the 50 floor a pause answer overflowed the viewport on short screens.

**Short-viewport compaction.** Below 640px height: `.sk-footer` `line-height: 1.2`, `.sk-stat-visual` top padding `--sk-space-1`, `.sk-feedback` min-height 2.4 lines of `--sk-text-sm`, `.sk-stage` margin-top 0. The stage floor stays at 50, so the chrome gives up height and the card does not shrink. Fix: the page scrolled vertically on short viewports (`d51e2c0`).

**Feedback box.** `.sk-fb-row` is a message box over a controls row.

- `.sk-fb-msg` (icon, subject, title, answer text) has `max-height: 100%` and `overflow-y: auto` with `overscroll-behavior: contain`. `Feedback.tsx` measures it with a `ResizeObserver` and gives it `tabIndex=0` only while `scrollHeight > clientHeight`, so a keyboard user can scroll it and a short line adds no tab stop.
- `.sk-fb-controls` (Why? and Next) is outside the scrolling box on its own row, so Next is never pushed off screen.
- `.sk-why-text` is `max-height: 40dvh` with `overflow-y: auto`; it takes a tab stop only while open and overflowing.
- The announcement is unchanged. The live region (`useAnnouncer`, `aria-live="polite"`) carries the full text whatever the box shows.
- `.sk-why` is an outlined pill (`--sk-hairline` border, `--sk-radius-pill`, `--sk-touch-target` min height and width). Fix: a bare text button did not read as a control (`de1495b`).

**Footer toggle and three actions.** `.sk-toggle` is `flex: none`, so a long data credit in the footer cannot squeeze it to 46px and push its dot off the page (`820f3aa`). `.sk-actions[data-count="3"]` uses `repeat(3, minmax(0, 1fr))`; below 360px width the label drops to `--sk-text-sm` with `nowrap`, a smaller gap and key cap padding, and the button side padding goes to 0, so a label like "Recycling" fits its column at 320px (`c31ffd5`).

## Error model

The UI never shows raw errors (Req 3.2). It maps failures to screens and events:

| Failure | Screen | Event |
|---|---|---|
| `parseAppConfig` / `parseDeck` issues | error | `error` with issues |
| `createEngine` errors (`deck-config-mismatch`, `unknown-function`) | error | `error` with engine errors |
| deck loader rejects | error | `error` with `{ code: "deck-load-failed" }` |
| `restore` / `loadSession` discarded a snapshot | (fresh session) | `diagnostic` (from `onDiagnostic`) |
| `saveSession` / `recordCompleted` / `clearSession` → `storage-unavailable` | unchanged | `diagnostic` |
| `dispatch` error (`wrong-phase`, `session-complete`, …) | unchanged | `diagnostic` |
| `invalid-selection` (custom selector) | unchanged | `diagnostic` |

In development builds (`process.env.NODE_ENV !== "production"`), the error screen also logs the issues with `console.error` once, so app authors see paths; players never do.

## Testing strategy

| Kind | What | Req |
|---|---|---|
| Unit (Vitest) | `dragFrame` table: dead zone, axis choice, thresholds at 70px and 0.28 × size, tilt clamp, reduced rotation 0, undeclared direction; `clampToViewport`; `isTap`; `releaseOutcome` | 6.2–6.6, 7.2, 7.3 |
| Unit | controller transitions table, including stale loader attempt and complete-on-load | 2, 3, 4 |
| Unit | copy resolution order, `formatCopy` braces and unknown placeholders, `joinList` | 21.2–21.4 |
| Unit | stat views per kind, unseen trait, preview marks and strength buckets, preview line order, deltas from unseen | 11, 12, 13 |
| Component (Testing Library, jsdom) | every action button's name equals its label and has `aria-keyshortcuts`; stats expose sentences and hide visible parts; card group name; progressbar values; Why? toggles `aria-expanded`; pause Next focus; error/empty/resume headings focused; live region text after an answer | 5.1, 9.2, 11.4, 14.3, 14.5, 15.2, 16.1, 3.6 |
| Component | keyboard-only play-through to results in both modes (generated two-action decks, fixed seed, memory store, fake timers); key repeat ignored; keys ignored in a text input | 10, 23.4 |
| Component | pointer drag via `fireEvent.pointerDown/Move/Up` with mocked `offsetWidth`: commit past threshold, spring back below, tap ignored | 6.4–6.6 |
| Component | storage throwing on `set`: game continues, `diagnostic` emitted | 4.2 |
| Static | no `next` import, no colour literal outside `src/tokens/`, no emoji code points, `"use client"` at top of every `.tsx` and `index.ts` | 1.2, 1.3, 20.2, N4 |

Layout fit at 390 × 844 and 320 × 568, real motion and reduced motion in a browser are checked by the apps' Playwright smoke tests (QA, `e2e/`), not here (Req 23.5).

Until `@swiperkit/core` groups 2–4 land, `test/stub-engine.ts` implements the `Engine` interface for sequential order, both modes and all three timings, typed against the contract, so groups 1–4 of the tasks can proceed. Each test file imports the engine from one module so the swap to the real core is a one-line change.

## Resolved decisions

All decided on 2026-11-02: U3 and U9 by the Producer, the rest are this spec's proposed answers, accepted. None changes the approved schema or core contract.

| # | Question | Decision | Date |
|---|---|---|---|
| U1 | Should the UI parse `config` and `deck` itself, or take parsed values? | Take `unknown` and parse (Req 2.2). Every app gets the designed error screen for a bad deck, and the app shell has no validation code. | 2026-11-02 |
| U2 | The feedback line uses a short card name ("Quiet villa"), but `Card` has only `title`. | Optional `cardSubject(card)` prop, default `card.title` (Req 14.8). TravelTaste passes `meta.short`; no schema field. A `card.shortTitle` field stays a possible later additive schema change. | 2026-11-02 |
| U3 | swiper-core's `recommend` once specified cosine. | Resolved: the approved core uses the weighted mean `Σ w·score / Σ w` (swiper-core Req 11.5, decision C4). The default `results.recommend.note` describes it. | 2026-11-02 |
| U4 | The PoC first-run line says traits "start at 50%"; core reports unseen traits as `seen: false`. | Unseen shows `--` and "not seen yet" (core Req 10.4); the app's `hint.first` copy explains the neutral start. No core change. | 2026-11-02 |
| U5 | swiper-schema defaults classification to `feedback.timing: "pause"`. | Keep the schema default (quiz behaviour); FoodSense sets `feedback: { timing: "inline" }`. The UI supports both (Req 14.2, 14.5). | 2026-11-02 |
| U6 | Should custom effects be previewed while dragging? | No. Preview reads only `traits` primitives (design "Views"). | 2026-11-02 |
| U7 | Is `<ThemeVariantToggle>` in scope? | Yes, minimal: `aria-pressed` and a name. The app owns where it sits, reading `?theme=` and persisting the choice; the template's `app/Game.tsx` carries that small hook (foodsense Q6 fallback), so the UI exports no variant hook. | 2026-11-02 |
| U8 | Where do default tokens live? | The Designer adds `src/tokens/tokens.css` (values of `docs/design/poc/tokens.css`) before UI group 3 merges; UI imports it from the stylesheet and exports it as `./tokens.css`. | 2026-11-02 |
| U9 | Root changes for UI tests. | Done by the Producer: root devDependencies `react@19`, `react-dom`, `@types/react`, `@types/react-dom`, `@testing-library/react`, `@testing-library/dom`, `jsdom`; `vitest.config.ts` runs `packages/ui/**` in jsdom, includes `*.test.tsx`, `*-app/**` and `templates/**` tests and excludes `e2e`. `packages/ui/tsconfig.json` is the UI mate's (task 1.1); the Producer adds the root `tsconfig.json` reference when the package lands. | 2026-11-02 |
| U10 | Should the stats be configurable in `swiper.config.ts` instead of a prop? | Prop for now (`stats`), default from mode. A `ui.stats` config field would be an additive schema change, only if a later app needs it without code. | 2026-11-02 |
| U11 | Should the engine expose a "preview action" dry run? | No: the preview is computed from config primitives, and deltas from `traitScores` before and after. | 2026-11-02 |
| U12 | Card `actions` subsets with direction gaps. | Buttons for unavailable actions are disabled (Req 9.5), their direction springs back (Req 6.3), and their keys do nothing. | 2026-11-02 |
| U13 | Which attribute carries the Haunted tokens? | `data-theme-variant` on the app root, set by the app shell (Producer, after the Designer's `haunted.css` shipped). `SwipeSession` keeps `data-sk-variant` on the session root as its state hook (copy, tests). Reason: the session root excludes the footer toggle and data credit, so tokens scoped there would miss them. | 2026-11-02 |

No open questions remain.
