# Tasks: swiper-core

Owner of every task: `[Engine]`. Each numbered group is one reviewable PR into `main`. Only start once `requirements.md` says `Status: approved`.

Dependencies (schema groups are swiper-schema tasks):

| Group | Needs merged | Files |
|---|---|---|
| 1 | schema 1–2 | `result.ts`, `random.ts`, `rules.ts` (evaluator only) |
| 2 | core 1, schema 1–5 | `registry.ts`, `engine.ts`, `effects.ts`, `resolveExpected` in `rules.ts` |
| 3 | core 2 | `order.ts` |
| 4 | core 2 | `scores.ts`, `results.ts` |
| 5 | core 2 (5.5 also needs core 3) | `persist.ts`, serialize/restore in `engine.ts` |

Groups 3, 4 and 5 can be built at the same time by different people; each wires one entry point into `engine.ts`, so expect a small merge there.

- [x] 1. Results, determinism primitives and the rule evaluator (PR 1)
  - [x] 1.1 `[Engine]` Add `src/result.ts`: `Result`, `EngineError`, `EngineErrorCode` (full list from design), `ok`, `err`.
    - _Requirements: 15.1, 15.3_
  - [x] 1.2 `[Engine]` Add `src/random.ts`: `createRng` (mulberry32) and `shuffle` (Fisher–Yates, new array). Unit test pins the first 5 values for seeds 0, 1 and 2026 so the algorithm never drifts.
    - _Requirements: 16.1, 16.2_
  - [x] 1.3 `[Engine]` Add `src/rules.ts`: `resolvePath` (own properties, array indices, `try/catch`) and `evaluateRule` (structural dispatch, depth cap, `try/catch`).
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  - [x] 1.4 `[Engine]` Unit tests: each operator's truth table from swiper-schema design, `not` over a missing field, `all: []` / `any: []`, `__proto__` paths.
    - _Requirements: 6.1, 6.2, 6.3_
  - [x] 1.5 `[Engine]` Property test `rule evaluation is total`: `arbRule` (swiper-schema task 2.6) and `fc.anything()` subjects (plus malformed rules) always return a boolean; a missing field never matches a non-`exists` condition.
    - _Requirements: 17.8, 6.4, N4_
  - [x] 1.6 `[Engine]` Static test: `packages/core/src` has no `eval(`, `new Function`, `Function(`, `Math.random`, `Date`, `crypto`, `setTimeout`.
    - _Requirements: N2, 16.3_
  - [x] 1.7 `[Engine]` Checkpoint: `pnpm check` passes.

- [x] 2. Engine, session lifecycle and effects (PR 2)
  - [x] 2.0 `[Engine]` Add `resolveExpected` to `src/rules.ts`, with unit tests for first-match-wins, no match → `null`, and `{ from: "card" }`.
    - _Requirements: 7.1, 7.2, 7.3_
  - [x] 2.1 `[Engine]` Add `src/registry.ts`: `Registry`, `CustomEffect`, `CustomSelector`, `CustomResult`, `defineRegistry`.
    - _Requirements: 14.1, 14.2_
  - [x] 2.2 `[Engine]` Add `createEngine` in `src/engine.ts`: run `checkDeckAgainstConfig`, check `collectFunctionRefs` against the registry, compute `fingerprint`, return `Result<Engine, EngineError[]>`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  - [x] 2.3 `[Engine]` Implement `createSession`, `dispatch` (action, advance, restart, invalid event), `applyAction`, `advance`, `currentCard`, `availableActions`, `progress` per the design pseudocode, with `sequential` order only.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 7.4, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4, 9.1_
  - [x] 2.4 `[Engine]` Add `src/effects.ts`: the seven primitives per the design table, exposure update, `-0` normalisation, `traitDeltas`; custom effects validated as JSON, failure aborts the transition.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 14.3, N7_
  - [x] 2.5 `[Engine]` Unit tests: one per effect primitive, every error code from `dispatch`, pause vs inline timing, empty deck starts complete, failed transitions return the same reference.
    - _Requirements: 2.2, 3.5, 3.6, 4.1, 4.3, 5.1_
  - [x] 2.6 `[Engine]` Property test `every card has at least one valid action`.
    - _Requirements: 17.1_
  - [x] 2.7 `[Engine]` Property test `every declared action resolves to a valid transition`.
    - _Requirements: 17.2_
  - [x] 2.8 `[Engine]` Property test `progress never exceeds deck length`, with sequences that include unknown ids, stray `advance` and actions after completion; also asserts the card partition (Req 2.3) after every step.
    - _Requirements: 17.3, 9.2, 2.3, 15.2_
  - [x] 2.9 `[Engine]` Checkpoint: `pnpm check` passes.

- [ ] 3. Order strategies (PR 3)
  - [x] 3.1 `[Engine]` Add `src/order.ts` with `baseOrder` / `pick` for `sequential` and `shuffle` (`order.seed ?? state.seed`).
    - _Requirements: 8.1, 8.2_
  - [x] 3.2 `[Engine]` Implement `balanced` (algorithm B) and unit-test the no-adjacent-repeat property on hand-made decks and its tie-breaks.
    - _Requirements: 8.3_
  - [x] 3.3 `[Engine]` Implement `adaptive` (algorithm A, both modes) with unit tests for each tie-break.
    - _Requirements: 8.4_
  - [x] 3.4 `[Engine]` Implement `custom` selectors with the `queue[0]` fallback and `invalid-selection` diagnostic.
    - _Requirements: 8.5, 14.2, 14.3_
  - [x] 3.5 `[Engine]` Property test `every strategy presents each card once`.
    - _Requirements: 8.6_
  - [x] 3.6 `[Engine]` Checkpoint: `pnpm check` passes.

- [ ] 4. Trait scores and result strategies (PR 4)
  - [ ] 4.1 `[Engine]` Add `src/scores.ts`: `traitScores` with the ADR 0002 normalisation over `exposure + config.traits.prior`, the `seen` flag (unseen → `score 0.5`, no division), plus archetype selection (fallback, blend, single).
    - _Requirements: 10.1, 10.2, 10.4, 10.6, 11.4_
  - [ ] 4.2 `[Engine]` Add `src/results.ts`: `score-summary`, `category-breakdown`, `trait-profile`, `recommend` (weighted mean `Σ w·score / Σ w`, `0` when `Σ w = 0`, ties by id), `custom` (JSON-validated, never throws); `getResult` returns `null` before completion.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8_
  - [ ] 4.3 `[Engine]` Unit tests reproducing both worked examples from design (domain-free card names), asserting every number in their tables, including the `prior: 0` column and its single-archetype result, and the recommend table (74 / 64 / 59, `match` 0.738 / 0.641 / 0.585).
    - _Requirements: 10.1, 10.6, 11.2, 11.3, 11.4, 11.5, N5_
  - [ ] 4.4 `[Engine]` Unit tests for the prior: one loved weight-1 card with prior 1 → `0.75` / 75; five in a row → `11/12` / 92; a declared trait never carried → `seen: false`, `score: 0.5`, with prior 1 and with prior 0 (no `NaN`); prior 0 after one loved weight-1 card → `1.0`.
    - _Requirements: 10.4, 10.5, 10.6_
  - [ ] 4.5 `[Engine]` Property test `a completed deck always produces a result`, including empty decks.
    - _Requirements: 17.4, 11.7_
  - [ ] 4.6 `[Engine]` Property test `preference scores stay inside their declared range`, over `prior` in `{0} ∪ (0, 10]`.
    - _Requirements: 17.5, 10.3, 10.7_
  - [ ] 4.7 `[Engine]` Property test `trait scores move toward the answer and never reach 1 with a prior`: after every step each trait's new score lies between its old score and `0.5 + 0.5·c`; score is non-decreasing in `profile` at fixed exposure and prior; `seen` iff `exposure > 0`; with `prior > 0` seen scores stay strictly below 1 and above 0, including a run of 1000 full-weight loves; with `prior = 0` the score equals the raw formula.
    - _Requirements: 10.4, 10.6, 10.7, 10.8, 10.9_
  - [ ] 4.8 `[Engine]` Property test `recommendation match is a bounded weighted mean`: `match` in `[0, 1]`; an item with one positive-weight trait has `match = score[t]`; equal weights give the arithmetic mean; an all-zero-weight item has `match = 0`; shuffling the catalog gives the same ranked list, ties by id.
    - _Requirements: 11.5, 11.8, 11.9_
  - [ ] 4.9 `[Engine]` Checkpoint: `pnpm check` passes.

- [ ] 5. Serialization, persistence and determinism (PR 5)
  - [ ] 5.1 `[Engine]` Add `deckFingerprint` (FNV-1a 32 over `stringifyDeck`), `engine.serialize` (sorted keys) and `engine.restore` (parse, version, fingerprint, ids, partition and phase checks).
    - _Requirements: 12.1, 12.2, 12.4, 12.5_
  - [ ] 5.2 `[Engine]` Add `src/persist.ts`: `KeyValueStore`, `createMemoryStore`, `createWebStore(storage)`, `sessionKey`, `saveSession`, `loadSession` (discard stale/invalid with a diagnostic), `clearSession`, `recordCompleted` (cap 20), `listCompleted` (drop malformed entries).
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, N3_
  - [ ] 5.3 `[Engine]` Unit tests: a throwing store yields `storage-unavailable`; a snapshot for another deck is discarded; corrupted JSON is discarded.
    - _Requirements: 12.4, 13.3, 13.4_
  - [ ] 5.4 `[Engine]` Property test `serialize then restore is lossless` over states reached by arbitrary sequences.
    - _Requirements: 17.7, 12.3_
  - [ ] 5.5 `[Engine]` Property test `the same input sequence produces the same result` (two engines, same config, deck, seed and events, all order strategies).
    - _Requirements: 17.6, N1_
  - [ ] 5.6 `[Engine]` Property test `deck build primitives are deterministic` (`createRng`, `shuffle`, `evaluateRule`, `resolveExpected`, `stringifyDeck` run twice give identical output; `shuffle` is a permutation).
    - _Requirements: 17.9, 16.1, 16.2_
  - [ ] 5.7 `[Engine]` Timing test: `dispatch` on a generated 1000-card deck stays under 5 ms per call.
    - _Requirements: N6_
  - [ ] 5.8 `[Engine]` Checkpoint: `pnpm check` passes.
