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
| `src/order.ts` | the four strategies + custom selector |
| `src/scores.ts` | `traitScores`, archetype |
| `src/results.ts` | result strategies |
| `src/persist.ts` | `KeyValueStore`, stores, `sessionKey`, save/load/completed, `deckFingerprint` |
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
  getResult(state: SessionState): SessionResult | null;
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
export function loadSession(store: KeyValueStore, engine: Engine): Result<SessionState | null>;
export function clearSession(store: KeyValueStore, engine: Engine): Result<void>;
export function recordCompleted(store: KeyValueStore, engine: Engine, state: SessionState, at: number): Result<void>;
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
  switch event.type
  "restart": return ok(createSession({ seed: event.seed }), null)
  "advance": if phase != feedback                    -> err wrong-phase
             return ok(selectNext(state), null)
  "action":  if phase == complete                    -> err session-complete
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
| `{ review: true }` | append `card.id` to `review` if absent | `review = true` |
| `{ traits: c }` | for each declared `t` with `card.traits[t]` defined: `profile[t] += c × card.traits[t]` | `traitDeltas` |
| `{ flag: f }` | append `card.id` to `flags[f]` if absent | none |
| `{ custom: n, args }` | `v = registry.effects[n]({ prev: state.custom[n], card, actionId, correct, args, state })`; require `JsonValueSchema` to accept `v`; `custom[n] = v` | none |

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

**Range (invariant 5).** Card weights are in `[0, 1]` and the per-list sum of `traits` coefficients is in `[-1, 1]` (Open questions C2), so each answer changes `profile[t]` by at most the weight it adds to `exposure[t]`, and by induction `|profile[t]| <= exposure[t]`.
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
| `recommend` | `u[t] = score[t]` over declared traits; `w_i[t] = item.traits[t] ?? 0`; `match = (u·w_i) / (‖u‖ ‖w_i‖)`, `0` if a norm is 0; sort `match` desc, id asc; first `topN`; `percent = round(100 × match)` |
| `custom` | `registry.results[name]({ state, deck, config, args })`, validated as JSON; failure → `data: null, error` |

## Serialization and persistence

- `serialize(state)` = `JSON.stringify({ kind: "swiperkit-session", schemaVersion: SCHEMA_VERSION, fingerprint, state })` with sorted keys (same canonicaliser as `stringifyDeck`).
- `restore(raw)`: `JSON.parse` in `try/catch` → `parseSessionSnapshot` → version check → fingerprint and ids → partition check, unknown card ids, and `phase`/`current` consistency → `ok(state)`.
- Lossless (invariant 7) holds because the state is plain JSON with finite numbers and no `-0` (N7), and doubles round-trip exactly through `JSON`.
- `saveSession` writes `serialize(state)` to `sessionKey(...)`; the UI calls it after every transition (designer flow: "progress is saved on this device after every card"). Writes never block rendering: they are synchronous and small, and failures return `storage-unavailable`.
- `loadSession` returns `ok(null)` when nothing is stored; on `invalid-serialized-state` / `stale-session` / `unsupported-schema-version` it removes the key, calls `onDiagnostic`, and returns `ok(null)`.
- Completed list: key `sessionKey(...) + ":completed"`, JSON array, newest last, max 20. Entries failing a structural check (`at`, `seed`, `answered`, `total` finite numbers, `result` an object) are dropped on read.
- FR-10 mapping: deck position (`queue`, `current`), decisions (`answers`), score (`points`, `streak`, `bestStreak`), preference model (`profile`, `exposure`), completed sessions (completed list).

## Error model

| Code | Raised by | When |
|---|---|---|
| `deck-config-mismatch` | `createEngine` | `checkDeckAgainstConfig` issue; `path` copied |
| `unknown-function` | `createEngine` | a referenced name is missing; `details: { kind, name }` |
| `unknown-action` / `action-not-allowed` | `dispatch` | Req 3.5 |
| `wrong-phase` / `session-complete` | `dispatch` | Req 3.5, 4.2 |
| `invalid-event` | `dispatch` | unknown `event.type` |
| `stale-session` | `dispatch`, `restore` | ids or fingerprint differ |
| `custom-function-failed` | `dispatch` | custom effect threw or returned non-JSON |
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
       meta: { grade: "nutrition_grade" }, explanation: "why",
       source: { dataset: "open-dataset", idField: "code" } },
select: { size: 3, seed: 2026, balanceBy: "expected" }
// swiper.config.ts (excerpt)
mode: "classification", traits: { items: [{ id: "sugar", label: "Sugar" }] },
actions: [{ id: "occasional", label: "Occasional", direction: "left",  key: "ArrowLeft" },
          { id: "everyday",   label: "Healthy",    direction: "right", key: "ArrowRight" }],
expected: { rules: [{ when: { field: "traits.sugar", gt: 0.45 }, action: "occasional" },
                    { when: { field: "meta.grade", in: ["a", "b"] }, action: "everyday" }],
            otherwise: "skip-card" },
effects: { onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "category" }],
           onWrong:   [{ streak: "reset" }, { review: true }] },
feedback: { timing: "pause" }, order: { strategy: "sequential" },
result: [{ strategy: "score-summary" }, { strategy: "category-breakdown" }]
```

Build (in `@swiperkit/data`, using core's `resolveExpected`):

| Record | `sugars_100g` → `traits.sugar` | `meta.grade` | Expected |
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

Recommend over a 3-item catalog (`u = [0.800, 0.489, 0.670, 0.727]`):

| Item (adv, cul, food, nat) | cosine | percent | rank |
|---|---|---|---|
| Fjord trek (0.8, 0.1, 0.2, 0.9) | 0.885 | 89 | 1 |
| Harbour old town (0.2, 0.5, 0.9, 0.2) | 0.793 | 79 | 2 |
| Gallery city (0.1, 0.9, 0.6, 0.1) | 0.670 | 67 | 3 |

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

Unit tests: one per effect primitive, each strategy's tie-breaks, archetype branches, both worked examples (with domain-free names: `alpha`, `beta`, …), storage failure paths, a static scan for `eval`/`Function`, and the N6 timing bound. Counterexamples found by fast-check become unit tests (testing.md). Tests inject seeds; nothing reads real time.

## Open questions

| # | Question | Proposed answer |
|---|---|---|
| C1 | Earlier ADR text said exposure is summed over cards **shown**. Shown or answered? The current card is shown but has no effect yet. | **Answered** cards. Exposure moves in the same transition as the profile, so the live meter never dips when a card appears. The ADR now says "answered" (commit 96bca84). |
| C2 | Two `traits` effects in one list (`[{traits: 1}, {traits: 0.5}]`) can push `|profile|` past `exposure`. | Schema adds a cross-field check: the sum of `traits` coefficients in one effect list is in `[-1, 1]` (code `traits-sum-out-of-range`). Added to swiper-schema Req 4.5. |
| C3 | Designer PoC meters start at **0%** and say "100% means you loved all of it", with pass = "Nothing added". ADR normalisation is centred: start at **50%**, pass lowers the score. | Keep the ADR formula. The Designer updates the meter copy ("50% is neutral"; show "not seen yet" when `exposure = 0`). An app that wants "pass adds nothing" sets `pass: []`; the all-pass fallback ("The Open Mind") still works because no score rises above 0.5. |
| C4 | Designer copy defines "% match" as "the average of your scores for what the place is known for"; ADR says cosine. | Keep cosine for the contract (ADR). Recommend the ADR change in R2 below; it would be an additive `similarity` option, not a breaking change. |
| C5 | Blend name when `blends["a+b"]` is missing. ADR: "a near-tie gives a blended name". | Fall back to the single top archetype. Generating a name ("X / Y") reads badly in UI copy. |
| C6 | Should a session re-evaluate expected rules at run time? | No. The build writes `card.expected`; the engine trusts the validated deck. One evaluation point means build report and game always agree. |
| C7 | `tally` only in `onCorrect` (ADR example) gives no wrong counts per category. | Category breakdown derives misses from `review` cards, as the ADR says ("from `tally` + `review`"). No extra state. |
| C8 | Seeds: who picks the session seed? | The app shell picks one at session start (for example from `crypto.getRandomValues` in the UI layer) and it is persisted in the state. `order.seed` pins it for demos. Core never generates seeds. |

### Recommended ADR 0002 changes

| # | Change | Why |
|---|---|---|
| R1 | Fix the expected-rule example to `field: "meta.nutriscore"` and add `map.meta` and `map.category` to the map example. | The rule runs over the mapped card; `nutriscore` is not a card field (schema Q2, Q4). |
| R2 | Consider defining "match" as the weighted mean `Σ w[t]·score[t] / Σ w[t]` instead of cosine. Still open. | It matches the designer's explanation word for word, is easier to explain in the UI, and stays in [0, 1]. In the example above (prior 1) it gives 74%, 64%, 59% instead of cosine's 89%, 79%, 67%; the ranking is the same. The prior compresses scores toward 50%, which pulls the weighted mean down while cosine barely moves, because cosine ignores vector length. |
| R3 | State that `select.filter` sees the raw record and `balanceBy`/`dedupeBy` see the mapped card. | Removes the stage-order ambiguity (schema Q1). |
| R4 | Bound the `traits` coefficient (and per-list sum) to `[-1, 1]` in the ADR. ("Over cards answered" is in the ADR as of 96bca84.) | The ADR's invariant-5 argument (`|profile| ≤ exposure`) depends on this bound, which the ADR does not state (C2). |
| R7 | Name `traits.prior` against the config shape: `traits` is `{ prior, items }` (swiper-schema Q10). | The ADR names `traits.prior`, but no ADR example shows the trait declaration. |
| R8 | The stage-4 preference example `effects: { love, pass, skip: [] }` has a `skip` key with no `skip` action. | Schema Req 4.3 requires the effect keys to equal the action ids exactly, so the example as written is rejected. Either add a `skip` action or drop the key. |
| R5 | Drop the separate quiz mode from PRD FR-04 or define it as classification + `pause` feedback. | Keeps two modes in the engine (schema Q5). |
| R6 | Add `deck.catalog` as the source of recommendation items. | The ADR doesn't say where `recommend` gets its catalog (schema Q6). |
