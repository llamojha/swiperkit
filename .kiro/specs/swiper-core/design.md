# Design: swiper-core

Implements ADR 0002 stages 3–5 (order, effects, result) and the shared rule evaluator for `@swiperkit/core`. The public API below is the **contract**. All types not defined here come from `@swiperkit/schema` (swiper-schema design).

## Overview

```text
AppConfig + Deck + Registry ──createEngine──► Engine (immutable, validated once)
                                               │
seed ──createSession──► SessionState ──dispatch(event)──► { state', outcome } | error (state unchanged)
                                               │
                         currentCard / availableActions / progress / traitScores / getResult
                                               │
                         serialize ─► string ─► KeyValueStore (injected)  ─► restore
```

- Pure reducer: `dispatch` never mutates its input; the state is plain JSON (N7).
- Only runtime dependency: `@swiperkit/schema`. No React, DOM globals, Node built-ins, `Date` or `Math.random`.

## Build time vs run time

| Concern | Where | Core's part |
|---|---|---|
| Read raw files (JSON, JSONL, CSV) | `@swiperkit/data` | none |
| Stage 1 map: value sources, templates, `scale` clamp, drop-and-count | `@swiperkit/data` | `resolvePath` |
| Stage 2 select: `filter` over raw records, `balanceBy`, `dedupeBy`, seeded sample, `size` | `@swiperkit/data` | `evaluateRule`, `createRng`, `shuffle` |
| Expected answers (`expected.rules`, `otherwise: "skip-card"`) | `@swiperkit/data`, once per card | `resolveExpected` |
| Catalog build | `@swiperkit/data` | same primitives |
| Write `deck.json`, `deck.report.json` | `@swiperkit/data` | none (`stringifyDeck` is in schema) |
| Stage 3 order, stage 4 effects, stage 5 result, persistence | `@swiperkit/core` in the browser | all of this spec |

## Module layout

| File | Contents |
|---|---|
| `src/result.ts` | `Result`, `EngineError`, `EngineErrorCode`, `ok`, `err` |
| `src/random.ts` | `createRng`, `shuffle` |
| `src/rules.ts` | `resolvePath`, `evaluateRule`, `resolveExpected` |
| `src/engine.ts` | `createEngine`, `Engine`, transition logic |
| `src/effects.ts` | primitive effects, custom effect call |
| `src/own.ts` | internal: `readOwn`, `setOwn`, `ensureOwn`. Own-property reads and `defineProperty` writes, so data keys such as `__proto__` and `constructor` cannot corrupt `tallies`, `flags`, `profile`, `exposure` or `custom`. Not re-exported. |
| `src/order.ts` | the four strategies + custom selector |
| `src/scores.ts` | `traitScores`, archetype |
| `src/results.ts` | result strategies |
| `src/persist.ts` | `KeyValueStore`, stores, `sessionKey`, save/load/completed, `deckFingerprint`. Group 2 ships only `fnv1a32` and `deckFingerprint` (the engine needs the fingerprint); the rest arrives in group 5. |
| `src/registry.ts` | registry types, `defineRegistry` |
| `src/index.ts` | public re-exports only |

## Public API

```ts
// result.ts
export type Result<T, E = EngineError> = { ok: true; value: T } | { ok: false; error: E };
export type EngineErrorCode =
  | "deck-config-mismatch" | "unknown-function"
  | "unknown-action" | "action-not-allowed" | "wrong-phase" | "session-complete" | "invalid-event"
  | "custom-function-failed" | "invalid-selection"
  | "invalid-serialized-state" | "stale-session" | "unsupported-schema-version"
  | "storage-unavailable";
export type EngineError = { code: EngineErrorCode; message: string; path?: (string | number)[]; details?: JsonValue };

// random.ts
export function createRng(seed: number): () => number;                 // mulberry32(seed >>> 0), [0, 1)
export function shuffle<T>(items: readonly T[], rng: () => number): T[]; // Fisher–Yates, new array

// rules.ts
export function resolvePath(subject: unknown, path: FieldPath): unknown;
export function evaluateRule(rule: Rule, subject: unknown): boolean;   // total
export function resolveExpected(expected: Expected, card: Card): ActionId | null;

// engine.ts
export type SessionEvent =
  | { type: "action"; actionId: string }
  | { type: "advance" }
  | { type: "restart"; seed: number };
export type Transition = Result<{ state: SessionState; outcome: Outcome | null }>;
export type Progress = { answered: number; total: number; position: number; fraction: number };
export type TraitScore = { trait: TraitId; label: string; raw: number; exposure: number; seen: boolean; score: number; percent: number };
// seen = exposure > 0. Unseen traits carry score 0.5 / percent 50 so vectors stay numeric; the UI shows "not seen yet".

export interface EngineInput {
  config: AppConfig;                         // parsed by parseAppConfig
  deck: Deck;                                // parsed by parseDeck
  registry?: Registry;
  onDiagnostic?: (d: EngineError) => void;   // non-fatal: invalid-selection, discarded snapshots
}
export function createEngine(input: EngineInput): Result<Engine, EngineError[]>;

export interface Engine {
  readonly config: AppConfig;
  readonly deck: Deck;
  readonly fingerprint: string;
  createSession(opts: { seed: number }): SessionState;
  dispatch(state: SessionState, event: SessionEvent): Transition;
  applyAction(state: SessionState, actionId: string): Transition;   // = dispatch({ type: "action" })
  advance(state: SessionState): Transition;                          // = dispatch({ type: "advance" })
  currentCard(state: SessionState): Card | null;
  availableActions(state: SessionState): readonly Action[];
  progress(state: SessionState): Progress;
  traitScores(state: SessionState): readonly TraitScore[];
  getResult(state: SessionState): SessionResult | null;   // null unless phase is "complete" and state.appId/deckId match this engine's config and deck
  serialize(state: SessionState): string;
  restore(raw: string): Result<SessionState>;
}

// results.ts
export type SessionResult = { answered: number; total: number; sections: ResultSection[] };
export type Archetype = { kind: "single" | "blend" | "fallback"; traits: TraitId[]; name: string };
export type ResultSection =
  | { kind: "score-summary"; points: number; correct: number; wrong: number; answered: number; total: number; accuracy: number; bestStreak: number }
  | { kind: "category-breakdown"; by: FieldPath; categories: { key: string; correct: number; review: number }[]; strong: string[]; toReview: string[]; reviewCards: CardId[] }
  | { kind: "trait-profile"; traits: TraitScore[]; archetype: Archetype }
  | { kind: "recommend"; items: { id: CardId; title: string; match: number; percent: number }[] }
  | { kind: "custom"; name: string; data: JsonValue | null; error?: EngineError };

// registry.ts
export type CustomEffect = (input: Readonly<{
  prev: JsonValue | undefined; card: Card; actionId: ActionId; correct: boolean | null;
  args: JsonValue | undefined; state: SessionState;            // state before this transition
}>) => JsonValue;
export type CustomSelector = (input: Readonly<{
  queue: readonly Card[]; state: SessionState; seed: number; step: number; // step = answers.length
}>) => CardId;
export type CustomResult = (input: Readonly<{
  state: SessionState; deck: Deck; config: AppConfig; args: JsonValue | undefined;
}>) => JsonValue;
export type Registry = {
  effects?: Readonly<Record<string, CustomEffect>>;
  selectors?: Readonly<Record<string, CustomSelector>>;
  results?: Readonly<Record<string, CustomResult>>;
};
export function defineRegistry<const R extends Registry>(registry: R): R;

// persist.ts
export interface KeyValueStore { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void }
export type StorageLike = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
export type CompletedSummary = { at: number; seed: number; answered: number; total: number; result: SessionResult };
export function createMemoryStore(): KeyValueStore;
export function createWebStore(storage: StorageLike): KeyValueStore;   // methods may throw; persist.ts catches
export function sessionKey(appId: string, deckId: string): string;     // "swiperkit:v1:<appId>:<deckId>"
export function deckFingerprint(deck: Deck): string;                   // FNV-1a 32 of stringifyDeck(deck), 8 hex
export function saveSession(store: KeyValueStore, engine: Engine, state: SessionState): Result<void>;
export function loadSession(store: KeyValueStore, engine: Engine, onDiagnostic?: (d: EngineError) => void): Result<SessionState | null>;
export function clearSession(store: KeyValueStore, engine: Engine): Result<void>;
export function recordCompleted(store: KeyValueStore, engine: Engine, state: SessionState, at: number): Result<void>;   // wrong-phase, nothing written, when getResult(state) is null
export function listCompleted(store: KeyValueStore, engine: Engine): CompletedSummary[];
```

Re-exported from schema for convenience: none. Apps import schema types from `@swiperkit/schema`.

## Session state

Type: `SessionState = z.output<typeof SessionStateSchema>` (swiper-schema design, "Session snapshot").

| Field | Meaning |
|---|---|
| `format` | `1`. State layout version, independent of `schemaVersion` |
| `appId`, `deckId` | Copied from config and deck; checked on `dispatch` and `restore` |
| `seed` | Session seed (`seed >>> 0`) |
| `phase` | `answering` (a card awaits an action) → `feedback` (pause timing only; awaits `advance`) → `complete` |
| `queue` | Card ids not yet presented, in strategy base order |
| `current` | Card being shown (answering or feedback), else `null` |
| `answers` | `{ cardId, actionId, correct }` in answer order |
| `points`, `streak`, `bestStreak` | From `score` and `streak` effects |
| `tallies` | `tallies[path][value][outcomeKey]` counts from `tally` effects |
| `review` | Card ids from `review` effects, first-hit order, unique |
| `flags` | `flags[name]` card ids from `flag` effects, unique |
| `profile` | Raw trait sums; every declared trait initialised to `0` |
| `exposure` | Σ card weight per trait over answered cards; initialised to `0` |
| `custom` | Last value returned by each custom effect, by name |
| `lastOutcome` | Outcome of the latest action, or `null` after start/restart |

Partition invariant (Req 2.3): `answers.cardId ∪ {current if not yet answered} ∪ queue` = all deck card ids, pairwise disjoint. In phase `feedback`, `current` equals the last answered card.

`Outcome` (schema `OutcomeSchema`): `cardId, actionId, step, correct, expected, pointsDelta, points, streak, traitDeltas[], review, explanation`. The UI builds feedback and the `aria-live` announcement from it ("correct, score 1, streak 1"; "Adventure and Nature went up").

## Transitions

```text
dispatch(state, event):
  if state.appId/deckId differ from engine            -> err stale-session
  (an "action" whose state.current names a card id not in the deck -> err stale-session)
  switch event.type
  "restart": if seed is not a finite number          -> err invalid-event
             return ok(createSession({ seed: event.seed }), null)
  "advance": if phase != feedback                    -> err wrong-phase
             return ok(selectNext(state), null)
  "action":  if actionId is not a string            -> err invalid-event
             if phase == complete                    -> err session-complete
             if phase == feedback                    -> err wrong-phase
             if actionId not declared                -> err unknown-action
             if actionId not in card.actions ?? all  -> err action-not-allowed
             correct = classification ? actionId == card.expected : null
             list    = classification ? (correct ? onCorrect : onWrong) : effects[actionId]
             key     = classification ? (correct ? "correct" : "wrong") : actionId
             s = applyEffects(state, list, card, key)   // may fail -> err custom-function-failed
             s.exposure[t] += card.traits[t] for each declared t on card
             s.answers.push({ cardId, actionId, correct }); s.lastOutcome = outcome
             return ok(timing == "pause" ? { ...s, phase: "feedback" } : selectNext(s), outcome)
  default:                                            -> err invalid-event

selectNext(s):
  if s.queue empty -> { ...s, phase: "complete", current: null }
  id = order.pick(s)            // see Order strategies
  -> { ...s, phase: "answering", current: id, queue: s.queue without id }

createSession({ seed }):
  base = order.baseOrder(deck, seed)    // ids
  s0 = initial state with queue = base
  return selectNext(s0)
```

## Effects

Applied left to right on a working copy; the input state is never touched. Sums use effect order, then trait declaration order (N1).

| Primitive | Semantics | Outcome field |
|---|---|---|
| `{ score: n }` | `points += n` | `pointsDelta += n` |
| `{ streak: "increment" }` | `streak += 1; bestStreak = max(bestStreak, streak)` | `streak` |
| `{ streak: "reset" }` | `streak = 0` | `streak` |
| `{ tally: p }` | `v = resolvePath(card, p)`; for each `x` in (`Array.isArray(v) ? v : [v]`) that is a string or finite number: `tallies[p][String(x)][key] += 1`; missing: no-op | none |
| `{ review: true }` | append `card.id` to `review` if absent | `review = true` whenever the effect ran, even if the card was already listed |
| `{ traits: c }` | for each declared `t` with `card.traits[t]` defined: `profile[t] += c × card.traits[t]` | `traitDeltas`: per trait, the net delta over the whole effect list, in trait declaration order; traits whose net is 0 are omitted |
| `{ flag: f }` | append `card.id` to `flags[f]` if absent | none |
| `{ custom: n, args }` | `v = registry.effects[n]({ prev: state.custom[n], card, actionId, correct, args, state })`; require `JsonValueSchema` to accept `v`; `custom[n] = structuredClone(v)` (the function receives `structuredClone`d inputs and cannot alias engine state; the stored value never aliases an object the function still holds) | none |

`-0` is normalised to `0` after each addition (N7). `exposure` is updated after the effect list, for every answered card, whatever the action (Req 5.3).

## Rule evaluator

- `resolvePath`: split on `.`; for each segment, if the current value is an array and the segment is a canonical non-negative integer, index it; else if it is a non-null object and `Object.hasOwn(obj, seg)`, read it; else return `undefined`. The whole function is wrapped in `try/catch` (throwing getters, proxies) returning `undefined`.
- `evaluateRule`: structural dispatch on the rule's own keys; anything that matches no variant returns `false`. Recursion depth is capped at `MAX_RULE_DEPTH + 1`; deeper input returns `false`. Operator semantics: swiper-schema design table. Wrapped in `try/catch` returning `false`.
- `resolveExpected`: Req 7. Called by the build only.

## Order strategies

Each strategy provides `baseOrder(deck, seed): CardId[]` (run once in `createSession`) and `pick(state): CardId` (run on every `selectNext`). `seedUsed = order.seed ?? state.seed`.

| Strategy | `baseOrder` | `pick` |
|---|---|---|
| `sequential` | deck order | `queue[0]` |
| `shuffle` | `shuffle(deck ids, createRng(seedUsed))` | `queue[0]` |
| `balanced` | algorithm B below | `queue[0]` |
| `adaptive` | `shuffle(deck ids, createRng(seedUsed))` | algorithm A below |
| `custom` | deck order | `registry.selectors[name]({ queue, state, seed: seedUsed, step })`; invalid → `queue[0]` + `invalid-selection` diagnostic |

**Algorithm B (balanced).** Group cards by `key = String(resolvePath(card, by) ?? "")` (arrays use their first element). Groups keep deck first-appearance order; cards inside a group keep deck order. Repeat until empty: candidates = non-empty groups whose key differs from the last taken key, or all non-empty groups if none differ; take the next card of the candidate with the most remaining cards, ties by group order.

**Algorithm A (adaptive).**
- Classification: for each category `c` present in `queue` (`card.category ?? ""`), `acc(c) = (correct_c + 1) / (seen_c + 2)` from `answers`. Choose min `acc`, ties: fewer `seen_c`, then the category of the earliest queue card. Return the earliest queue card in that category.
- Preference: among declared traits carried by at least one queue card, choose min `exposure[t]`, ties by declaration order. Return the queue card with the highest `traits[t]`, ties by queue order. If no queue card carries a declared trait, return `queue[0]`.

Adaptive and balanced are pure functions of deck, seed and state, so they are deterministic (invariant 6).

## Trait scores and archetype

```text
prior      = config.traits.prior                      // schema default 1, finite, >= 0
seen[t]    = exposure[t] > 0
score[t]   = seen[t] ? clamp01(0.5 + 0.5 × profile[t] / (exposure[t] + prior)) : 0.5
percent[t] = round(100 × score[t])
```

`traits` is the declared list `config.traits.items`; "declaration order" means its order.

**Range (invariant 5).** Card weights are in `[0, 1]` and the per-list sum of `traits` coefficients is in `[-1, 1]` (swiper-schema Req 4.5, Resolved C2), so each answer changes `profile[t]` by at most the weight it adds to `exposure[t]`, and by induction `|profile[t]| <= exposure[t]`.
- `prior > 0`: `|profile[t]| <= exposure[t] < exposure[t] + prior`, so `|ratio| < 1` and `score` is strictly inside `(0, 1)` without the clamp (Req 10.7).
- `prior = 0`, seen: `|ratio| <= 1`, so `score` is in `[0, 1]`; 100% means every answered card carrying `t` received the full positive coefficient (Req 10.6).
- Unseen: the division is skipped, so `prior = 0` never divides by zero (Req 10.4).

The clamp stays only as a guard against float rounding.

**Movement (Req 10.8).** Write `D = exposure[t] + prior` and `r = profile[t] / D`. An answer with summed coefficient `c` on a card of weight `w` gives `r' = (profile[t] + c·w) / (D + w) = (D·r + w·c) / (D + w)`, the weighted mean of `r` and `c`. So the score moves toward `0.5 + 0.5·c` and never overshoots it. A full Love (`c = 1`) never lowers a score; a full-weight Pass with `c = −0.5` pulls the score toward 25% from either side. The prior acts as `prior` units of neutral evidence (`r = 0`) present before the first card.

With `prior = 1` and full-weight loves: 1 card → 75%, 2 → 83%, 3 → 88%, 4 → 90%, 5 → 92% (`0.5 + 0.5·n/(n+1)`).

50% is neutral. A seen trait at exactly 50% and an unseen trait both report `score: 0.5`; `seen` is what tells them apart.

Archetype (Req 11.4): sort traits by `score` desc, ties by declaration order → `top`, `second`.
1. If `top.score <= 0.5` → `{ kind: "fallback", traits: [], name: fallback }`.
2. Else if `second` exists, `top.score − second.score < blendGap`, and `blends[key]` exists where `key` is the two ids joined by `+` in declaration order → `{ kind: "blend", traits: [a, b], name }`.
3. Else → `{ kind: "single", traits: [top.trait], name: archetypes[top.trait] }`.

## Result strategies

| Strategy | Formula / source |
|---|---|
| `score-summary` | `correct`, `wrong` counted from `answers`; `accuracy = answered ? correct / answered : 0`; `points`, `bestStreak` from state |
| `category-breakdown` | keys = values at `by` over deck cards, first-appearance order, kept if `tallies[by][key]` exists or a review card has that key; `correct = tallies[by][key].correct ?? 0`; `review` = review cards with that key; `strong`: `correct > 0 && review == 0`; `toReview`: `review > 0` |
| `trait-profile` | `traitScores(state)` + archetype |
| `recommend` | for each item `i` in `deck.catalog`: `T_i` = declared traits with `item.traits[t]` defined; `W = Σ_{t∈T_i} w[t]`; `match = W > 0 ? clamp01(Σ_{t∈T_i} w[t]·score[t] / W) : 0` with `score` from `traitScores` (unseen = 0.5); sums in trait declaration order (N1); sort `match` desc, then id asc by code point; first `topN`; `percent = round(100 × match)` |
| `custom` | `registry.results[name]({ state, deck, config, args })` on copies of its inputs, output validated as JSON and cloned; a throw, non-JSON output or unregistered name → a `custom` section with `data: null` and `error: { code: "custom-function-failed", message, details: { result: name } }`; the other sections are unaffected |

**Why `match` stays in `[0, 1]` (Req 11.8).** `match` is a convex combination of trait scores, each in `[0, 1]`, so it lies between the item's lowest and highest trait score. With one positive-weight trait it equals that score; with equal weights it is the plain average. The UI explains it in one sentence: "the average of your scores for what this item is known for, weighted by how much it is known for each". The clamp only guards float rounding.

**Why the ranking is deterministic (Req 11.9).** `match` depends only on the state and the item; sorting by `(−match, id)` is a total order because catalog ids are unique (swiper-schema Req 8.5), so any input order gives the same list.

Cosine similarity was the earlier proposal. It is not in the contract; it may be added later as an optional `similarity` field on the `recommend` strategy without breaking existing configs.

## Serialization and persistence

- `serialize(state)` = `stringifyCanonical({ kind: "swiperkit-session", schemaVersion: SCHEMA_VERSION, fingerprint, state })`: pretty-printed, keys sorted by code point, trailing newline (the same canonicaliser as `stringifyDeck`).
- `restore(raw)` checks in this order and returns the first failure:
  1. `JSON.parse` in `try/catch`; failure → `invalid-serialized-state`.
  2. `parseSessionSnapshot`; an `unsupported-schema-version` issue → `unsupported-schema-version`, any other issue → `invalid-serialized-state`.
  3. Snapshot `fingerprint` differs from the engine's → `stale-session`.
  4. `state.appId` / `state.deckId` differ from the config and deck → `stale-session`.
  5. Structural check (`checkState`), each failure → `invalid-serialized-state`: a card id in `answers`, `current`, `queue`, `review` or `flags` that is not in the deck; answers, current card (when answering) and queue not covering each deck card exactly once; an answer with an undeclared action; `complete` with a current card or a non-empty queue; `answering` without a current card; `feedback` without `pause` feedback timing, or whose current card is not the last answered card; `profile` or `exposure` keys different from the declared traits.
  6. `ok(state)`.
- Lossless (invariant 7) holds because the state is plain JSON with finite numbers and no `-0` (N7), and doubles round-trip exactly through `JSON`.
- `saveSession` writes `serialize(state)` to `sessionKey(...)`; the UI calls it after every transition (designer flow: "progress is saved on this device after every card"). Writes never block rendering: they are synchronous and small, and failures return `storage-unavailable`.
- `loadSession(store, engine, onDiagnostic?)` returns `ok(null)` when nothing is stored; on `invalid-serialized-state` / `stale-session` / `unsupported-schema-version` it removes the key, calls the optional `onDiagnostic` argument, and returns `ok(null)`. The callback is a third parameter because `Engine` does not expose the `onDiagnostic` passed to `createEngine`. A throwing store gives `storage-unavailable`.
- `recordCompleted` calls `engine.getResult(state)`; when that is `null` (the state is not complete, or belongs to another app or deck) it returns `wrong-phase` and writes nothing.
- Completed list: key `sessionKey(...) + ":completed"`, JSON array, newest last, max 20. Entries failing a structural check (`at`, `seed`, `answered`, `total` finite numbers, `result` an object) are dropped on read.
- FR-10 mapping: deck position (`queue`, `current`), decisions (`answers`), score (`points`, `streak`, `bestStreak`), preference model (`profile`, `exposure`), completed sessions (completed list).

## Error model

| Code | Raised by | When |
|---|---|---|
| `deck-config-mismatch` | `createEngine` | `checkDeckAgainstConfig` issue; `path` copied |
| `unknown-function` | `createEngine` | a referenced name is missing; `details: { kind, name }` |
| `unknown-action` / `action-not-allowed` | `dispatch` | Req 3.5 |
| `wrong-phase` / `session-complete` | `dispatch` | Req 3.5, 4.2 |
| `invalid-event` | `dispatch` | unknown `event.type`; `restart` with a non-finite or non-number `seed`; `action` with a non-string `actionId` |
| `stale-session` | `dispatch`, `restore` | ids or fingerprint differ; on `dispatch` of an `action`, `state.current` names a card id not in the deck |
| `custom-function-failed` | `dispatch`; `getResult` (as the `error` of a `custom` section) | custom effect or result threw, returned non-JSON, or (result) is not registered |
| `invalid-selection` | diagnostic only | custom selector failed; engine used `queue[0]` |
| `invalid-serialized-state` / `unsupported-schema-version` | `restore` | Req 12.4 |
| `storage-unavailable` | persist functions | store threw |

No public function throws for typed input (Req 15.2). Programmer errors that types already exclude (e.g. passing a non-object as `state`) are not defended beyond that.

## Worked examples (illustrative numbers only)

### Classification: FoodSense-style deck, rules over mapped fields

```ts
// deck.config.ts (excerpt)
map: { id: "code", title: "product_name", category: "group",
       traits: { sugar: { field: "nutriments.sugars_100g", scale: [0, 50] } },
       meta: { nutriscore: "nutriscore_grade" }, explanation: "why",
       source: { dataset: "open-dataset", idField: "code" } },
select: { size: 3, seed: 2026, balanceBy: "expected" }
// swiper.config.ts (excerpt)
mode: "classification", traits: { items: [{ id: "sugar", label: "Sugar" }] },
actions: [{ id: "occasional", label: "Occasional", direction: "left",  key: "ArrowLeft" },
          { id: "everyday",   label: "Healthy",    direction: "right", key: "ArrowRight" }],
expected: { rules: [{ when: { field: "traits.sugar", gt: 0.45 }, action: "occasional" },
                    { when: { field: "meta.nutriscore", in: ["a", "b"] }, action: "everyday" }],
            otherwise: "skip-card" },
effects: { onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "category" }],
           onWrong:   [{ streak: "reset" }, { review: true }] },
feedback: { timing: "pause" }, order: { strategy: "sequential" },
result: [{ strategy: "score-summary" }, { strategy: "category-breakdown" }]
```

Build (in `@swiperkit/data`, using core's `resolveExpected`):

| Record | `sugars_100g` → `traits.sugar` | `meta.nutriscore` | Expected |
|---|---|---|---|
| Gummy sweets (`sweets`) | 60 → 1.0 (clamped) | e | `occasional` (rule 1) |
| Wholegrain crackers (`snacks`) | missing → no trait | b | `everyday` (rule 1 misses on missing field, rule 2) |
| Plain yoghurt (`dairy`) | 4.7 → 0.094 | a | `everyday` (rule 2) |
| Cola | 10.6 → 0.212 | e | none → **dropped**, counted in the report |

Session: sweets → `occasional` (correct), crackers → `everyday` (correct), yoghurt → `occasional` (wrong), each followed by `advance`.

| After | points | streak | bestStreak | review |
|---|---|---|---|---|
| sweets | 1 | 1 | 1 | [] |
| crackers | 2 | 2 | 2 | [] |
| yoghurt | 2 | 0 | 2 | [yoghurt] |

Result:

```json
{ "answered": 3, "total": 3, "sections": [
  { "kind": "score-summary", "points": 2, "correct": 2, "wrong": 1, "answered": 3, "total": 3, "accuracy": 0.667, "bestStreak": 2 },
  { "kind": "category-breakdown", "by": "category",
    "categories": [{ "key": "sweets", "correct": 1, "review": 0 }, { "key": "snacks", "correct": 1, "review": 0 }, { "key": "dairy", "correct": 0, "review": 1 }],
    "strong": ["sweets", "snacks"], "toReview": ["dairy"], "reviewCards": ["yoghurt"] } ] }
```

(`accuracy` is `2/3`; shown rounded here.)

### Preference: TravelTaste-style deck, trait effects + recommend

```ts
mode: "preference",
traits: { prior: 1,  // the schema default, written out for the example
          items: [{ id: "adventure", label: "Adventure" }, { id: "culture", label: "Culture" },
                  { id: "food", label: "Food" }, { id: "nature", label: "Nature" }] },
actions: [{ id: "pass", label: "Not for me", direction: "left",  key: "ArrowLeft" },
          { id: "love", label: "Love it",    direction: "right", key: "ArrowRight" }],
effects: { love: [{ traits: 1 }], pass: [{ traits: -0.5 }] },
feedback: { timing: "inline" }, order: { strategy: "sequential" },
result: [{ strategy: "trait-profile", fallback: "The Open Mind", blendGap: 0.1,
           archetypes: { adventure: "The Trailblazer", culture: "The Scholar", food: "The Taster", nature: "The Wanderer" },
           blends: { "adventure+nature": "The Explorer" } },
         { strategy: "recommend", topN: 3 }]
```

| Card (weights) | Action | profile after (adv, cul, food, nat) |
|---|---|---|
| Hut hike (adv 0.9, nat 0.8) | love | 0.9, 0, 0, 0.8 |
| Night market (food 0.9, cul 0.4) | love | 0.9, 0.4, 0.9, 0.8 |
| Museum (cul 0.9) | pass | 0.9, −0.05, 0.9, 0.8 |
| Sea kayak (adv 0.6, nat 0.9) | love | 1.5, −0.05, 0.9, 1.7 |
| Beach resort (nat 0.5, food 0.3) | pass | 1.5, −0.05, 0.75, 1.45 |

Scores with `prior = 1`, so `score = 0.5 + 0.5 × profile / (exposure + 1)`:

| Trait | profile | exposure | seen | score | percent | (prior 0) |
|---|---|---|---|---|---|---|
| adventure | 1.5 | 1.5 | true | 0.800 | 80 | 100 |
| culture | −0.05 | 1.3 | true | 0.489 | 49 | 48 |
| food | 0.75 | 1.2 | true | 0.670 | 67 | 81 |
| nature | 1.45 | 2.2 | true | 0.727 | 73 | 83 |

The last column is the same session with `prior: 0`; it reproduces the pre-prior numbers. Adventure, carried by two loved cards, now reads 80% instead of 100%.

Archetype: top adventure 0.800, second nature 0.727, gap 0.073 < 0.1 and `blends["adventure+nature"]` exists → `{ kind: "blend", traits: ["adventure", "nature"], name: "The Explorer" }`. (With `prior: 0` the gap is 0.170 and the result is the single "The Trailblazer".)

Recommend over a 3-item catalog, `match = Σ w·score / Σ w` with the prior-1 scores (adventure 0.8000, culture 0.4891, food 0.6705, nature 0.7266):

| Item (adv, cul, food, nat) | Σ w·score | Σ w | match | percent | rank |
|---|---|---|---|---|---|
| Fjord trek (0.8, 0.1, 0.2, 0.9) | 1.4769 | 2.0 | 0.738 | 74 | 1 |
| Harbour old town (0.2, 0.5, 0.9, 0.2) | 1.1533 | 1.8 | 0.641 | 64 | 2 |
| Gallery city (0.1, 0.9, 0.6, 0.1) | 0.9951 | 1.7 | 0.585 | 59 | 3 |

Exact inputs: culture `0.5 − 0.025/2.3`, food `0.5 + 0.375/2.2`, nature `0.5 + 0.725/3.2 = 0.7265625`. The unit test asserts the percents and `match` to 3 decimals.

## Testing strategy

| Property test (name = invariant) | Generator | Check |
|---|---|---|
| `every card has at least one valid action` | config, deck, valid action prefix | `availableActions` non-empty while `answering` |
| `every declared action resolves to a valid transition` | same | each available action → `ok` |
| `progress never exceeds deck length` | config, deck, arbitrary event sequence (unknown ids, post-complete actions, stray `advance`) | `answered <= total`; failed transitions return the same reference |
| `a completed deck always produces a result` | sequences that answer every card | `getResult` non-null, sections match config |
| `preference scores stay inside their declared range` | preference configs with `prior` in `{0} ∪ (0, 10]`, any sequence | `0 <= score <= 1`, `|profile| <= exposure`; `0 < score < 1` for seen traits when `prior > 0` |
| `trait scores move toward the answer and never reach 1 with a prior` | preference configs, `prior` in `{0} ∪ (0, 10]`, any sequence | per trait and step: new score between old score and `0.5 + 0.5·c` (Req 10.8); score non-decreasing in `profile` at fixed exposure and prior (10.9); `seen` iff `exposure > 0` with unseen → 0.5 (10.4); `prior > 0` ⇒ seen scores strictly inside `(0, 1)` even after 1000 full loves (10.7); `prior = 0` equals the raw formula (10.6) |
| `the same input sequence produces the same result` | two engines, same inputs | deep-equal states, outcomes, results |
| `serialize then restore is lossless` | any reachable state | `restore(serialize(s))` deep-equals `s` |
| `rule evaluation is total` | `arbRule`, `fc.anything()` plus `arbRecord` | boolean, no throw; missing field ⇒ false for non-`exists` |
| `deck build primitives are deterministic` | seeds, arrays, rules, cards, decks | two runs identical; `shuffle` is a permutation |
| (supporting) `every strategy presents each card once` | all order strategies | answered ids are a permutation of deck ids |
| (supporting) `recommendation match is a bounded weighted mean` | preference configs with a catalog, any sequence, catalog permutations | `0 <= match <= 1`; one positive-weight trait ⇒ `match = score[t]`; equal weights ⇒ arithmetic mean; ranking identical for every catalog order, ties by id |

Unit tests: one per effect primitive, each strategy's tie-breaks, archetype branches, both worked examples (with domain-free names: `alpha`, `beta`, …), storage failure paths, a static scan for `eval`/`Function`, and the N6 timing bound. Counterexamples found by fast-check become unit tests (testing.md). Tests inject seeds; nothing reads real time.

## Resolved decisions

| # | Question | Decision | Date |
|---|---|---|---|
| C1 | Exposure over cards shown or answered? | Answered; exposure moves in the same transition as the profile (in ADR 0002) | 2026-11-02 |
| C2 | Two `traits` effects in one list can push `|profile|` past `exposure` | Each coefficient and each per-list sum in `[-1, 1]` (swiper-schema Req 4.5; ADR 0002) | 2026-11-02 |
| C3 | PoC meters start at 0%; ADR normalisation is centred at 50% | Keep the ADR formula; the UI says "50% is neutral" and shows "not seen yet" for unseen traits; an app wanting "pass adds nothing" sets `pass: []` | 2026-11-02 |
| C4 | Recommendation match: cosine or weighted mean? | Weighted mean `Σ w·score / Σ w` (Req 11.5, 11.8, 11.9; ADR 0002). Cosine may come later as an optional similarity, outside this contract | 2026-11-02 |
| C5 | Blend name when `blends["a+b"]` is missing | Fall back to the single top archetype | 2026-11-02 |
| C6 | Re-evaluate expected rules at run time? | No; the build writes `card.expected`, the engine trusts the validated deck (Req 7.4) | 2026-11-02 |
| C7 | `tally` only in `onCorrect` gives no wrong counts | The category breakdown derives misses from `review` cards (Req 11.3) | 2026-11-02 |
| C8 | Who picks the session seed? | The app shell, persisted in the state; `order.seed` pins it for demos; core never generates seeds (Req 16.3) | 2026-11-02 |
| C9 | Implementation findings recorded after code (no silent drift): stale `current` card, `src/own.ts`, `invalid-event` cases, `Outcome.review`, `traitDeltas`, clone of custom I/O, partial `persist.ts` | Written into Module layout, Transitions, Effects and Error model above. Reasons: a session saved against an older deck must fail typed, not crash; data keys like `__proto__` must act as plain keys; bad event payloads must return `invalid-event` instead of corrupting state; `review` reports that the effect ran; `traitDeltas` reports net movement so the UI never shows `+0`; a custom function must not alias engine state; the engine needs `deckFingerprint` in group 2 | 2026-11-02 |
| C10 | Implementation findings from groups 4-5 recorded after code: `getResult` returns `null` also for a state of another app or deck; a failing custom result becomes a section with `error`, not a failed result; `loadSession` takes `onDiagnostic` as a third parameter; `recordCompleted` refuses an incomplete state; `serialize` is canonical text; `restore` has a fixed check order | Written into Public API, Result strategies and Serialization and persistence above. Reasons: a stale state must not produce a result for the wrong deck; one failing custom result must not hide the others; `Engine` does not expose `createEngine`'s `onDiagnostic`; the completed list must hold only finished sessions; a stable serialization diffs and compares as text; the first failing check decides the error code the UI shows | 2026-11-02 |
| R1–R8 | ADR 0002 changes recommended by this spec (`meta.nutriscore`, `map.category`/`map.meta`, filter on raw records, coefficient bound, `traits` shape, effect keys = action ids, quiz = classification + pause, `deck.catalog`) | All applied in ADR 0002 (commit 2f2e9f1) | 2026-11-02 |

## Open questions

None. Nothing in this spec blocks implementation.
