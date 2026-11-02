Status: approved

# Requirements: swiper-core

## Introduction

`@swiperkit/core` is the framework-free run-time engine: stages 3–5 of ADR 0002 (order, effects, result) over a parsed app config and deck, plus the rule evaluator and determinism primitives that the build (`@swiperkit/data`) reuses for stages 1–2. It holds session state as plain JSON, transitions it with a pure reducer, computes results, and persists through an injected key-value store. Types come from `@swiperkit/schema` (see swiper-schema spec).

Glossary:

| Term | Meaning |
|---|---|
| Engine | The object returned by `createEngine` for one config + deck + registry |
| Session state | The JSON value describing one play-through (`SessionState`) |
| Transition | The result of dispatching an event: a new state plus an outcome, or an error with the state unchanged |
| Outcome | What one answer did: correctness, points, trait changes, explanation; used by the UI for feedback and announcements |
| Profile / exposure | Per-trait raw sum of applied trait effects / per-trait sum of card weights over answered cards |
| Prior | `config.traits.prior`: a neutral pseudo-exposure added to the score denominator so one card cannot decide a trait (default 1) |
| Seen | A trait with `exposure[t] > 0`; an unseen trait is shown as "not seen yet", not as a percentage |
| Match | How well a catalog item fits the player: the weighted mean of the player's trait scores, weighted by the item's trait weights |
| Registry | The app's named functions: custom effects, selectors and results |

## Requirements

### Requirement 1: Engine creation

**User Story:** As an app shell, I want to build an engine once from a validated config, deck and registry, so that a misconfiguration fails before the first card.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `createEngine({ config, deck, registry?, onDiagnostic? })` returning `Result<Engine, EngineError[]>`.
2. WHEN `checkDeckAgainstConfig` reports issues THE SYSTEM SHALL return `{ ok: false }` with one `deck-config-mismatch` error per issue.
3. IF a name from `collectFunctionRefs(config)` is missing from the registry THEN THE SYSTEM SHALL return an `unknown-function` error naming the kind and the name.
4. THE SYSTEM SHALL NOT mutate `config`, `deck` or `registry`.

### Requirement 2: Session lifecycle

**User Story:** As a player, I want a session that starts on a first card, moves through the deck and ends with a result, so that every play-through is complete and predictable.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `engine.createSession({ seed })` returning a `SessionState` in phase `answering` with `current` set to the first card chosen by the order strategy.
2. WHEN the deck has no cards THE SYSTEM SHALL return a state in phase `complete` with `current: null`.
3. THE SYSTEM SHALL keep every card id in exactly one of: `answers`, `current` (when not yet answered), `queue`.
4. WHEN the last card is answered and no feedback pause is pending THE SYSTEM SHALL set phase `complete` and `current: null`.
5. THE SYSTEM SHALL provide `engine.currentCard(state)` returning the current `Card` or `null`, and `engine.availableActions(state)` returning the actions allowed on it in declaration order (empty when no card is answerable).

### Requirement 3: Applying an action

**User Story:** As a player, I want each swipe, key or button press to resolve to exactly one engine transition, so that my answer always counts once and invalid input never breaks the game.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `engine.dispatch(state, event)` for events `{ type: "action", actionId }`, `{ type: "advance" }` and `{ type: "restart", seed }`, and the shorthands `applyAction(state, actionId)` and `advance(state)`.
2. WHEN phase is `answering` and `actionId` is available on the current card THE SYSTEM SHALL record the answer, apply the effects (Requirement 5), set `lastOutcome`, and return `{ ok: true, value: { state, outcome } }`.
3. WHEN mode is `classification` THE SYSTEM SHALL set `outcome.correct = (actionId === card.expected)` and apply `effects.onCorrect` or `effects.onWrong`.
4. WHEN mode is `preference` THE SYSTEM SHALL set `outcome.correct = null` and apply `effects[actionId]`.
5. IF `actionId` is not declared THEN THE SYSTEM SHALL return error `unknown-action`; IF it is declared but not in the card's `actions` THEN error `action-not-allowed`; IF phase is `feedback` THEN error `wrong-phase`; IF phase is `complete` THEN error `session-complete`.
6. WHEN any transition fails THE SYSTEM SHALL return the input state unchanged (same reference) and SHALL NOT invoke any custom function a second time.
7. WHEN `restart` is dispatched THE SYSTEM SHALL return the same value as `createSession({ seed })`.

### Requirement 4: Feedback timing

**User Story:** As a designer, I want one app to pause on an explanation and another to keep flowing, so that a learning app and a discovery app feel different.

#### Acceptance Criteria

1. WHEN `feedback.timing` is `pause` and an action succeeds THE SYSTEM SHALL set phase `feedback`, keep `current` on the answered card, and wait for `advance`.
2. WHEN `advance` is dispatched in phase `feedback` THE SYSTEM SHALL select the next card (or complete the session); in any other phase THE SYSTEM SHALL return error `wrong-phase`.
3. WHEN `feedback.timing` is `inline`, `end` or `none` THE SYSTEM SHALL select the next card in the same transition; the timing value only tells the UI when to show `outcome`.
4. THE SYSTEM SHALL include `card.explanation` (or `null`) in every outcome regardless of timing.

### Requirement 5: Effects engine

**User Story:** As an app author, I want small effect primitives with exact semantics, so that scoring, streaks, review lists and trait profiles come from config.

#### Acceptance Criteria

1. THE SYSTEM SHALL apply an effect list in order, each primitive as specified in design "Effects": `score` adds to `points`; `streak: increment` adds 1 and updates `bestStreak`; `streak: reset` sets 0; `tally: path` increments `tallies[path][value][outcomeKey]` for the card's value at `path` (each element if it is an array, nothing if missing); `review` appends the card id once; `traits: c` adds `c × weight[t]` to `profile[t]` for each trait the card carries; `flag: name` appends the card id to `flags[name]` once; `custom` calls the registered effect.
2. THE SYSTEM SHALL use `outcomeKey = "correct" | "wrong"` in classification and `outcomeKey = actionId` in preference.
3. WHEN any card is answered THE SYSTEM SHALL add `weight[t]` to `exposure[t]` for every trait the card carries, whatever the action.
4. WHEN a custom effect returns a JSON value THE SYSTEM SHALL store it at `custom[name]`; IF it throws or returns a non-JSON value THEN THE SYSTEM SHALL fail the whole transition with `custom-function-failed` and leave the state unchanged.
5. THE SYSTEM SHALL report in `outcome.traitDeltas` every trait whose profile changed, in trait declaration order, with the delta.

### Requirement 6: Rule evaluator

**User Story:** As the build and the engine, I want one total rule evaluator, so that filters and expected answers behave the same everywhere and never crash.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `evaluateRule(rule, subject): boolean` implementing the semantics table in swiper-schema design.
2. THE SYSTEM SHALL export `resolvePath(subject, path): unknown`, reading own properties only and numeric segments as array indices, returning `undefined` for any missing step or non-object.
3. WHEN a condition's field resolves to `undefined` or `null` THE SYSTEM SHALL treat it as no match (false), except `exists: false`, which is true.
4. THE SYSTEM SHALL NOT throw from `evaluateRule` for any `rule` and any `subject`, including malformed rules (which evaluate to false), cycles in `subject` and getters that throw.

### Requirement 7: Expected-answer resolution

**User Story:** As the deck build, I want to derive each card's expected action from ordered rules, so that unlabelled records become playable cards or are dropped.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `resolveExpected(expected, card): ActionId | null`.
2. WHEN `expected` has `rules` THE SYSTEM SHALL return the `action` of the first rule whose `when` matches the card, or `null` when none matches (the build then drops the card per `otherwise: "skip-card"`).
3. WHEN `expected` is `{ from: "card" }` THE SYSTEM SHALL return `card.expected ?? null`.
4. THE SYSTEM SHALL NOT evaluate expected rules during a session; at run time it SHALL use `card.expected` only.

### Requirement 8: Order strategies

**User Story:** As an app author, I want to choose how the next card is picked, so that a curated demo, a quiz and an adaptive deck all run on the same engine.

#### Acceptance Criteria

1. WHEN strategy is `sequential` THE SYSTEM SHALL present cards in deck order.
2. WHEN strategy is `shuffle` THE SYSTEM SHALL present a Fisher–Yates permutation driven by `createRng(seed)`, where `seed` is `order.seed` if set, else the session seed.
3. WHEN strategy is `balanced` THE SYSTEM SHALL interleave cards grouped by the value at `order.by` using the algorithm in design, so that no two consecutive cards share a group while another group still has cards.
4. WHEN strategy is `adaptive` THE SYSTEM SHALL pick each next card from the queue: in classification from the category with the lowest smoothed accuracy, in preference the card with the highest weight on the least-exposed trait, with ties broken as in design.
5. WHEN strategy is `custom` THE SYSTEM SHALL call the registered selector; IF it throws or returns an id not in the queue THEN THE SYSTEM SHALL take `queue[0]` and report an `invalid-selection` diagnostic through `onDiagnostic`.
6. THE SYSTEM SHALL present every card exactly once per session under every strategy.

### Requirement 9: Progress

**User Story:** As a player, I want to see how far I am, so that I know how many cards are left.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `engine.progress(state)` returning `{ answered, total, position, fraction }` where `answered = answers.length`, `total = deck.cards.length`, `position = min(answered + 1, total)` while not complete and `total` when complete, and `fraction = total ? answered / total : 1`.
2. THE SYSTEM SHALL keep `answered <= total` in every reachable state (invariant 3).

### Requirement 10: Trait scores (normalisation)

**User Story:** As a player of a preference app, I want trait percentages that are believable after a few cards, so that the profile feels earned.

#### Acceptance Criteria

1. THE SYSTEM SHALL compute `score[t] = clamp01(0.5 + 0.5 × profile[t] / (exposure[t] + prior))` when `exposure[t] > 0`, where `exposure[t]` is Σ weight[t] over answered cards carrying `t` and `prior` is `config.traits.prior` (ADR 0002 normalisation).
2. THE SYSTEM SHALL provide `engine.traitScores(state)` at any phase, returning one entry per declared trait in declaration order with `raw`, `exposure`, `seen`, `score` and `percent = round(100 × score)`.
3. THE SYSTEM SHALL keep `score[t]` in `[0, 1]` and `profile[t]` in `[-exposure[t], exposure[t]]` in every reachable state (invariant 5).
4. WHEN `exposure[t] = 0` THE SYSTEM SHALL report `seen: false`, `score: 0.5` and `percent: 50` for `t`, for every `prior` including `0`; the UI SHALL show "not seen yet" for an unseen trait instead of the percentage. WHEN `exposure[t] > 0` THE SYSTEM SHALL report `seen: true`.
5. WHEN the first answered card carrying `t` has weight 1 and is loved (effect coefficient `+1`) with `prior = 1` THE SYSTEM SHALL report `score: 0.75` (`percent: 75`) for `t`; WHEN five such cards are loved in a row THE SYSTEM SHALL report `score: 11/12` (`percent: 92`).
6. WHEN `prior = 0` THE SYSTEM SHALL compute exactly `clamp01(0.5 + 0.5 × profile[t] / exposure[t])` for seen traits (the pre-prior formula).
7. WHEN `prior > 0` THE SYSTEM SHALL keep every seen trait's score strictly inside `(0, 1)`, so no finite sequence of answers reaches 0% or 100% before rounding.
8. WHEN an answer applies a summed `traits` coefficient `c` to a card with weight `w > 0` on `t` THE SYSTEM SHALL move `score[t]` toward `0.5 + 0.5 × c` and never past it: the new score lies between the old score and `0.5 + 0.5 × c`, inclusive (the new ratio is the exposure-weighted mean of the old ratio and `c`).
9. WHEN `profile[t]` is higher and `exposure[t]` and `prior` are equal THE SYSTEM SHALL report a score that is not lower (the score is non-decreasing in the profile).

### Requirement 11: Result strategies

**User Story:** As a player, I want a result at the end that fits the app (a score and review list, or a profile and recommendations), so that every completed deck ends with something meaningful.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `engine.getResult(state)` returning `SessionResult` with one section per configured strategy in config order WHEN phase is `complete`, and `null` otherwise.
2. WHEN `score-summary` is configured THE SYSTEM SHALL return `points`, `correct`, `wrong`, `answered`, `total`, `accuracy = answered ? correct / answered : 0` and `bestStreak`.
3. WHEN `category-breakdown` is configured THE SYSTEM SHALL return per-category `correct` (from `tallies[by]`) and `review` (review cards in that category), `strong` = categories with `correct > 0` and `review = 0`, `toReview` = categories with `review > 0`, and `reviewCards` in review order; categories in deck first-appearance order.
4. WHEN `trait-profile` is configured THE SYSTEM SHALL return the trait scores and an archetype: `fallback` if the top score is `<= 0.5`; else a blend if `top − second < blendGap` and `blends["a+b"]` exists; else `archetypes[top]`; ties on score broken by trait declaration order.
5. WHEN `recommend` is configured THE SYSTEM SHALL compute for each item of `deck.catalog` `match = Σ w[t]·score[t] / Σ w[t]` over the declared traits `t` the item carries, where `w[t]` is the item's weight and `score[t]` comes from `traitScores` (an unseen trait counts as 0.5), with `match = 0` when `Σ w[t] = 0`; rank items by `match` descending, ties by item id ascending (code-point order); and return the top `topN` with `match` and `percent = round(100 × match)`. The contract has no cosine option.
6. WHEN `custom` is configured THE SYSTEM SHALL call the registered result; IF it throws or returns non-JSON THEN THE SYSTEM SHALL return the section with `data: null` and an `error`, and SHALL NOT throw.
7. WHEN phase is `complete` THE SYSTEM SHALL always return a non-null result, including for an empty deck (invariant 4).
8. THE SYSTEM SHALL keep every recommendation `match` in `[0, 1]`; WHEN an item carries exactly one trait with a positive weight THE SYSTEM SHALL report `match` equal to that trait's score; WHEN all of an item's weights are equal and positive THE SYSTEM SHALL report the arithmetic mean of those traits' scores.
9. WHEN the same state and the same catalog items are given in any catalog order THE SYSTEM SHALL return the same ranked list (the ranking is deterministic and independent of input order).

### Requirement 12: Serialize and restore

**User Story:** As a player, I want to leave and come back to the same place, so that a reload never loses my progress.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `engine.serialize(state): string` producing a `SessionSnapshot` JSON with the deck fingerprint.
2. THE SYSTEM SHALL provide `engine.restore(raw: string): Result<SessionState, EngineError>`, validating with `parseSessionSnapshot`, the fingerprint, the app and deck ids, and the card partition of Requirement 2.3.
3. WHEN `raw` was produced by `serialize(s)` on the same engine THE SYSTEM SHALL return a state deep-equal to `s` (invariant 7).
4. IF the JSON is malformed or fails validation THEN error `invalid-serialized-state`; IF the fingerprint, app id or deck id differ THEN error `stale-session`; IF the schema version is unsupported THEN error `unsupported-schema-version`.
5. THE SYSTEM SHALL export `deckFingerprint(deck): string` as the FNV-1a 32-bit hash, 8 lowercase hex digits, of `stringifyDeck(deck)`.

### Requirement 13: Persistence

**User Story:** As a player, I want progress, decisions, score, profile and completed sessions saved on this device, so that I can resume or see past runs without an account.

#### Acceptance Criteria

1. THE SYSTEM SHALL define `KeyValueStore { get(key): string | null; set(key, value): void; remove(key): void }` and export `createMemoryStore()` and `createWebStore(storage)` where `storage` has `getItem`, `setItem`, `removeItem`.
2. THE SYSTEM SHALL export `saveSession`, `loadSession`, `clearSession`, `recordCompleted` and `listCompleted`, keyed by `sessionKey(appId, deckId) = "swiperkit:v1:<appId>:<deckId>"`.
3. IF the underlying storage throws (quota, private mode, disabled) THEN THE SYSTEM SHALL return error `storage-unavailable` and SHALL NOT throw.
4. WHEN `loadSession` finds a stale or invalid snapshot THE SYSTEM SHALL remove it and return `{ ok: true, value: null }` with a diagnostic, so the app starts fresh.
5. WHEN `recordCompleted(store, engine, state, at)` is called on a complete state THE SYSTEM SHALL append `{ at, seed, answered, total, result }` to the completed list, keeping the 20 most recent; `at` is supplied by the caller.

### Requirement 14: Named-function registry

**User Story:** As an app author, I want to plug in a custom effect, selector or result by name, so that unusual apps need no core change.

#### Acceptance Criteria

1. THE SYSTEM SHALL export the `Registry`, `CustomEffect`, `CustomSelector` and `CustomResult` types and an identity `defineRegistry(registry)`.
2. THE SYSTEM SHALL look custom functions up only by the names in the config and SHALL NOT import app modules.
3. THE SYSTEM SHALL pass custom functions read-only inputs and SHALL treat their return values as untrusted (validated as JSON).

### Requirement 15: Error model

**User Story:** As an app shell and the UI, I want typed errors instead of exceptions, so that every failure maps to a designed error state.

#### Acceptance Criteria

1. THE SYSTEM SHALL return failures as `{ ok: false, error }` (or `errors` from `createEngine`) where `error: EngineError = { code, message, path?, details? }` and `code` is one of the codes in design "Error model".
2. THE SYSTEM SHALL NOT throw from any public function when called with values of its declared types.
3. THE SYSTEM SHALL keep `message` developer-facing; user-facing copy is the UI's job.

### Requirement 16: Determinism primitives

**User Story:** As the engine and the build, I want one seeded random source and one shuffle, so that the same seed gives the same order everywhere.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `createRng(seed): () => number` implementing mulberry32 over `seed >>> 0`, returning values in `[0, 1)`.
2. THE SYSTEM SHALL export `shuffle(items, rng)` implementing Fisher–Yates from the last index down with `j = floor(rng() × (i + 1))`, returning a new array.
3. THE SYSTEM SHALL NOT read `Date`, `Math.random`, `crypto`, timers or any I/O inside `@swiperkit/core`; seeds and timestamps are inputs.

### Requirement 17: Engine invariants

**User Story:** As the crew, I want every engine invariant from `structure.md` enforced by a property-based test, so that a regression is caught before review.

Each criterion is covered by a fast-check property in `packages/core`, named exactly as in quotes, over `arbAppConfig` / `arbDeckFor` (1–50 cards, 2–4 actions, both modes) and `arbActionSequence` (includes unknown ids and actions after completion).

#### Acceptance Criteria

1. **Invariant 1** — WHILE phase is `answering` THE SYSTEM SHALL return at least one action from `availableActions`. PBT: `every card has at least one valid action`.
2. **Invariant 2** — WHEN an action in `availableActions(state)` is dispatched in phase `answering` THE SYSTEM SHALL return `ok: true`. PBT: `every declared action resolves to a valid transition`.
3. **Invariant 3** — THE SYSTEM SHALL keep `progress.answered <= progress.total` after any sequence, valid or not. PBT: `progress never exceeds deck length`.
4. **Invariant 4** — WHEN a session reaches `complete` THE SYSTEM SHALL return a non-null result with one section per strategy. PBT: `a completed deck always produces a result`.
5. **Invariant 5** — THE SYSTEM SHALL keep every trait score in `[0, 1]` (strictly inside `(0, 1)` for seen traits when `prior > 0`) and every raw profile value in `[-exposure, exposure]`. PBT: `preference scores stay inside their declared range`, generated over `prior` in `{0} ∪ (0, 10]`.
6. **Invariant 6** — WHEN two engines with equal config, deck and seed receive the same event sequence THE SYSTEM SHALL produce deep-equal states, outcomes and results. PBT: `the same input sequence produces the same result`.
7. **Invariant 7** — WHEN any reachable state is serialized and restored THE SYSTEM SHALL return a deep-equal state. PBT: `serialize then restore is lossless`.
8. **Invariant 8** — WHEN any rule is evaluated over any value THE SYSTEM SHALL return a boolean without throwing, and a missing field SHALL never match a non-`exists` condition. PBT: `rule evaluation is total`.
9. **Invariant 9** — WHEN the build-time primitives (`createRng`, `shuffle`, `evaluateRule`, `resolveExpected`, `stringifyDeck`) run twice on the same inputs THE SYSTEM SHALL return identical outputs. PBT: `deck build primitives are deterministic`. The end-to-end byte-identical `deck.json` property is owned by the swiper-data spec.

## Non-functional requirements

| Id | Requirement |
|---|---|
| N1 | Determinism under a seed: all randomness flows from `createRng(seed)`; float sums run in a fixed order (trait declaration order, then effect order). Covered by 17.6. |
| N2 | No `eval`, `new Function` or code strings anywhere in `@swiperkit/core`; a static unit test scans `src/`. |
| N3 | Framework-free: the only runtime dependency is `@swiperkit/schema`; no React, Next.js, DOM globals or Node built-ins (`pnpm check:boundaries` plus the dependency list). `createWebStore` takes the storage object as a parameter instead of reading `window`. |
| N4 | Rule evaluation is total (Requirement 6.4, 17.8), and every public function is non-throwing for typed input (15.2). |
| N5 | Domain-free: no application words in code, messages, fixtures or test names. |
| N6 | Synchronous and fast: every engine call is synchronous with no I/O; `dispatch` on a 1000-card deck completes in under 5 ms on a developer laptop (one benchmark-style unit test with a generous bound). |
| N7 | State is plain JSON: no class instances, `Map`, `Set`, `undefined` values, `-0`, `NaN` or `Infinity` in `SessionState`. |
