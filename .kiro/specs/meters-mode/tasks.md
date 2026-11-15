# Tasks: meters-mode

Nothing here may start until `requirements.md` says `Status: approved` (gate G2: the owner approves, the Producer sets the line). Each numbered group is one reviewable PR into the phase branch, ending in a checkpoint. Builders tick their own boxes. Owner tags follow `crew.md`: `[Engine]` `packages/schema`, `packages/core`, `packages/data`; `[UI]` `packages/ui` except tokens; `[Designer]` `packages/ui/src/tokens/` and `docs/design/`; `[Curator]` `briefs/`; `[AppBuilder]` `templates/next-app/`, generated apps and the skill; `[QA]` `e2e/` and `docs/demo/generator-tests.md`, `docs/demo/generator-runs/`; `[Producer]` steering, root files, merges; `[SpecArchitect]` `.kiro/specs/**`.

The plan items map to groups as follows: T3 is group 1, T4 is group 2, T5 is group 3, T6 is group 4, T7 is group 5, T8 is group 6. Group 0 is the approval and amendment work that has to land with the contract.

Cut line (plan): if group 1 is not green by Tue 24 Nov 2026, stop the meters work and ship the two existing modes; keep group 0 notes out of `main`.

## Dependencies

| Group | Plan item | Owners | Needs merged | Can start early against |
|---|---|---|---|---|
| 0. Approval and amendments | G2 | Producer, SpecArchitect | this spec approved | none |
| 1. Schema and engine | T3 | Engine | group 0 | none (first to land) |
| 2. UI | T4 | UI, Designer | group 1 (types, `meter-summary`, outcome) | group 1 types through `contract-stub.ts` |
| 3. Lessons data and strategy | T5 | Engine, UI | group 1 (replay, session, schema) | group 1 |
| 4. Generator and skill | T6 | Curator, AppBuilder, QA | group 0; groups 1 and 3 for the config checks | brief and CSV drafting after group 0 |
| 5. Proof app | T7 | AppBuilder, Curator | groups 1 to 4 | none |
| 6. Verification | T8 | QA | groups 1 to 5 (task 6.1 can start after group 2) | `e2e/support` change |

## Tasks

- [ ] 0. Approval and amendments (PR 0)
  - Depends on: owner approval of this spec at G2.
  - [x] 0.1 `[Producer]` Set `Status: approved` in `requirements.md` after the owner approves at G2. Record the approval date in the session log.
    - _Requirements: all (gate)_
  - [ ] 0.2 `[SpecArchitect]` Add a dated amendment paragraph (as the 2026-11-02 trait-sources amendment did) to the head of `swiper-schema`, `swiper-data`, `swiper-core`, `swiper-ui` and `app-generator` requirements, naming the meters-mode requirement ids each one gains, and add the matching rows to their `tasks.md` (group "meters-mode amendment", unticked, pointing at this spec). The older specs stay approved; nothing in them changes meaning for the two existing modes.
    - _Requirements: 11.1, 11.2_
  - [ ] 0.3 `[Producer]` Update steering in the same change: `structure.md` (add the meters invariants M1 to M3 beside the nine), `product.md` (third app proves `meters`), `app-authoring.md` (a short "Meters apps" paragraph and the third mode in rule lists), `tech.md` (nothing to change in the stack; add the mode name to the schema line). Update `.kiro/hooks/generated-app-guard.kiro.hook` only if it names the contract version.
    - _Requirements: 10.1, 11.3, 11.5_
  - [ ] 0.4 `[Producer]` Checkpoint: spec files, amendments and steering merged; no `packages/` file changed.
    - _Requirements: 11.2_

- [ ] 1. Schema and engine (T3, PR 1)
  - Depends on: group 0.
  - Done when: `pnpm check` is green with the new tests; the schema parses a meters config and deck; the engine plays a meters deck to a normal finish and to an early end; the legacy fixtures round-trip byte-identically; `git diff --stat -- foodsense-app traveltaste-app recycle-app` is empty; `pnpm check:boundaries` passes with no domain word in `packages/`.
  - [x] 1.1 `[Engine]` FIRST, before any other edit: add `packages/core/test/fixtures/legacy-*.json` and the script that recorded them: one classification and one preference config and deck of neutral ids, with snapshots in the states answering, feedback and complete, serialised by the unmodified engine (record the commit id in the fixture header comment). Add the test that restores each and asserts `serialize(restore(x)) === x`. The test must pass on the unmodified code and stay unchanged afterwards.
    - _Requirements: 7.4, 12.10, 11.1_
  - [x] 1.2 `[Engine]` Add `packages/schema/src/meters.ts` (`MeterIdSchema`, `MeterDefSchema` with the midpoint default, `EndSideSchema`, `MetersSchema`), the `meters` union member in `app-config.ts` with optional `effects`, the `meter-summary` result strategy, `applyModeDefaults` (`inline` for meters), and the checks of design "Issue codes added" for config: `duplicate-meter`, `bad-meter-range`, `start-out-of-range`, `end-unknown-meter`, `end-start-on-limit`, `meters-traits-effect`, `meters-order-adaptive`, `effects-action-mismatch` for meters, `strategy-mode-mismatch` for `meter-summary` and for the existing strategies in meters mode, `missing-meters-map`, `meters-map-incomplete`, `unknown-action`, `unknown-meter`, `meters-map-wrong-mode`. Export the new types from `index.ts`; keep `SCHEMA_VERSION` `0.1.0`. Make `collectFunctionRefs`, `effectLists` and `checkEffects` read an optional `effects` as `{}`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 4.1, 4.2, 5.2, 6.2, N1_
  - [x] 1.3 `[Engine]` Add the optional `meters` field to `CardSchema` (no default), `meters` (map) to `CardMapSchema`, `meters` and `ended` to `SessionStateSchema`, `meterDeltas` to `OutcomeSchema`, and extend `checkDeckAgainstConfig` with `missing-meters`, `meters-incomplete`, `unknown-action`, `unknown-meter`, `meter-amount-out-of-range` for meters mode and `meters-not-allowed` for the other modes.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 6.1, 7.2_
  - [x] 1.4 `[Engine]` Schema tests: one passing and one failing case for each code added in 1.2 and 1.3; defaults (`min`, `max`, `start`, `feedback`); a card without `meters` parses and serialises to the same bytes as before; `traits` and `expected` rejected in meters mode; 1, 24 and 25 bars; add `arbMetersConfig` and `arbMetersDeck` to `packages/schema/src/testing.ts` (the existing `arbAppConfigInput` default modes stay `classification` and `preference`).
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 2.1, 2.2, 2.3, 2.4, N5_
  - [x] 1.5 `[Engine]` Add `packages/core/src/meters.ts` (`applyMeterStep`, `endedBy`, `replay`) and integrate it in `engine.ts`: conditional `meters` in `createSession`, the meter step after `applyEffects` in `applyAction` with `outcome.meterDeltas` only in meters mode, the end check, `selectNext` completing when `state.ended` is set, `advance` after an ending answer, and the meters-mode additions to `checkState` (replay equality, range, no answer after an end, `ended` iff last, relaxed complete-with-queue only with `ended`, `meters` or `ended` rejected in other modes). Compute `meter-summary` in `results.ts`; extend `ResultSection` and export the new types from `index.ts`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.3, 4.4, 4.5, 4.6, 4.7, 5.4, 7.2, 7.3, 7.5, 7.6, 7.7, 11.5_
  - [x] 1.6 `[Engine]` Core unit tests: `applyMeterStep` (clamp low, clamp high, zero, `-0`); `endedBy` (each side, `both`, first in declaration order, no `endWhen`); engine early end with timing `pause` and `inline`; early end on the first and on the last card; normal finish; restore rejections (wrong `meters`, an answer after an end, `ended` without cause, `meters` in another mode); `deckFingerprint` of a deck without `meters` unchanged; existing tests untouched.
    - _Requirements: 3.1, 3.2, 3.5, 4.3, 4.4, 4.5, 4.7, 7.5, 7.6, 7.8, 11.1_
  - [x] 1.7 `[Engine]` Property tests for meters (neutral ids): invariants 1 to 7 as restated in Requirement 12.1 to 12.6, and M1 and M2 of 12.8.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.8_
  - [x] 1.8 `[Engine]` Data: `map.meters` compile and read in `packages/data/src/pipeline/map.ts` (field path or const, whole number in range), the drop reason `bad-meter-value` in `errors.ts` and the report counters; tests with numeric strings, blank cells and a missing column; deterministic build with `map.meters`.
    - _Requirements: 6.3, 6.5, 6.6, 12.7, N2_
  - [x] 1.9 `[Engine]` Checkpoint: `pnpm check` passes; `git diff --stat -- foodsense-app traveltaste-app recycle-app` is empty.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.6_

- [ ] 2. UI (T4, PR 2)
  - Depends on: group 1 merged (types, `meter-summary`, `meterDeltas`).
  - Done when: UI component tests pass for a meters config at 1, 3, 6 and 7 bars with the stub engine; `pnpm check:tokens` passes with the new token pair; copy defaults contain every key of design "Copy keys added" except the lesson keys of group 3; the viewport check at 390x844 and 320x568 is run on the proof app in group 6 (the repository has no other built meters app to run it on).
  - [ ] 2.1 `[UI]` Re-export `MeterDef`, `MetersConfig` in `contract-stub.ts`. In `views/stats.ts` add the `meter` stat kind, `defaultStats` for meters, `buildStats` for meters (value, fill, loss side, icon, sentence with the risk sentence) and `decorateStats` deltas for meters. In `views/deltas.ts` add `meterDeltasOf` and `meterTone`.
    - _Requirements: 8.1, 8.2, 8.3, 9.1, 9.4, 11.5_
  - [ ] 2.2 `[UI]` In `views/feedback.ts` add the meters branch of `buildFeedback` (bars that rose and fell, no lesson, `why` null) and of `buildAnnouncement` (reuse `announce.preference` and `announce.change.*`, append `announce.ended` on an early end); make `previewFor` return `NO_PREVIEW` for meters.
    - _Requirements: 8.4, 8.8, 9.5_
  - [ ] 2.3 `[UI]` Render: `StatRow` meter gauge with the loss tick, one-line label with `title`, snap strip and scroll-into-view on focus for 7 or more bars, no fill transition and no pulse under reduced motion. Wire `SwipeSession` and the session controller so the stats get `state.meters` and the outcome deltas, and so a `complete` state with `ended` goes to the results screen (including after a `pause` feedback).
    - _Requirements: 8.1, 8.2, 8.4, 9.1, 9.2, 9.3, 9.4, 9.6, 9.7_
  - [ ] 2.4 `[Designer]` Tokens and design note: `--sk-gauge-tick` (or the nearest existing token) with its pair in `required-pairs.json` for the neutral and Haunted variants; a short section in `docs/design/` for the meters stat row, the end screen and the 320 px behaviour (minimum column width, label cut, strip). Review the screenshots of group 6 for polish.
    - _Requirements: 9.2, 9.3, 9.4, 9.9, N4_
  - [ ] 2.5 `[UI]` `ResultSections.tsx`: `MeterSummary` (heading for normal finish or early end, the per-bar rows with start mark, value and range, the per-bar and side override key). Styles for the rows in `packages/ui/src/styles/` using tokens only. Add the copy keys of design "Copy keys added" except the lesson keys; update `swiper-ui` design "Copy keys" table.
    - _Requirements: 8.5, 8.6, 9.8, N4, N6_
  - [ ] 2.6 `[UI]` Component tests (jsdom, `test/stub-engine.ts` extended for meters): stats at 1, 3, 6 and 7 bars, tone rules, clamped delta shown as applied, feedback lines, announcement text, `ResultSections` for finish and early end, no preview in meters mode, every new copy key present with no emoji, static test (no `next` import, no domain word) still passes.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.8, 9.1, 9.3, 9.5, 9.8, N4_
  - [ ] 2.7 `[UI]` Checkpoint: `pnpm check` passes.
    - _Requirements: 11.1, 11.4_

- [ ] 3. Lessons data and strategy (T5, PR 3)
  - Depends on: group 1 merged. The `Lessons` component needs group 2 task 2.5.
  - Done when: a scripted run of the worked example in a test returns exactly the bars, ending and lesson lines listed in `design.md` "Worked example"; the end screen shows them in a component test; `pnpm check` is green.
  - [ ] 3.1 `[Engine]` Schema: optional `lessons` on `CardSchema` (no default), `lessons` in `CardMapSchema`, the `lessons` result strategy with `limit` (1 to 8, default 3), `missing-lessons-map`, `lessons-not-allowed`, `strategy-mode-mismatch` for `lessons` outside meters mode; tests for each.
    - _Requirements: 5.1, 5.2, 5.3, 2.4, 6.1, N5_
  - [ ] 3.2 `[Engine]` Data: map `lessons` (value source per action) onto the card, empty or missing cell leaves the action without a line, over-long text drops as `invalid-card`; test with the worked example CSV (`r08` has no `lesson_deny`).
    - _Requirements: 6.4, 6.5, 12.7_
  - [ ] 3.3 `[Engine]` Add `packages/core/src/lessons.ts` (`lessonLines`) and the `lessons` case in `results.ts`; export `LessonLine`. Implement the ordering of design "Lessons" exactly: pinned first, driver rank, absolute delta, answer order; tie rule for the driver; fallback to `explanation`; `available`; never throws.
    - _Requirements: 5.5, 5.6, 5.7, 5.8, 5.9_
  - [ ] 3.4 `[Engine]` Unit and golden tests: driver ties, equal deltas, no driver (all zero), missing text skipped, fallback source, `limit`, `available`, pinned only on early end, the two scripted runs of the worked example and the `r08` fallback case; property M3; a timing guard with 24 meters and 1000 answers that finishes well under a second.
    - _Requirements: 5.5, 5.6, 5.7, 5.8, 12.3, 12.5, 12.8, 12.9, N3_
  - [ ] 3.5 `[UI]` `Lessons` section component (card title, "you chose", driver bar with signed delta, text, stopper marker, empty line), lesson copy keys, component test for ordered output, empty state and early-end pin.
    - _Requirements: 8.5, 8.6, 8.7, 9.8, N6_
  - [ ] 3.6 `[Engine]` Checkpoint: `pnpm check` passes.
    - _Requirements: 11.1, 11.3_

- [ ] 4. Generator and skill (T6, PR 4)
  - Depends on: group 0; groups 1 and 3 for the config check in the skill steps.
  - Done when: the skill says contract version 2; `references/brief.md` has the `Meters` section and a filled example; `node --test "e2e/generator/*.test.mjs"` passes with `SKILL_CONTRACT = 2`; m01 and m02 are in `cases.json`; one success run and one stop run pass in group 5 or 6 (the runs themselves are recorded there).
  - [x] 4.1 `[Curator]` Write `briefs/<meters-brief>/BRIEF.md` and `sample.csv` for m01: three bars, 40 or more rows, an original CSV with every amount and a lesson line for at least 90 percent of the cells, a Dataset section naming it original work under CC0 1.0 with link and date, a Decision table of two actions, a `Meters` section. Write the m02 variant: the same brief and a sample with the `deny_time` column removed. Give QA the answers for the manifest (names, app id, licence, domain, mode, domain words).
    - _Requirements: 10.2, 10.9, 13.1_
  - [x] 4.2 `[AppBuilder]` Update `SKILL.md`: `contract-version: 2` in the front matter and heading, `Skill contract: 2` in the log lines, Contract table, step 1 (read `Meters`, new `needs-input`), step 3 (mode `meters`), step 5 (the Meters bullet and column mapping), step 6 (the playability check and the `bad-meter-value` health rule), step 7 (copy keys for meters), step 8 (e2e), step 10 (log line). Add the new `needs-input` and `core-gap` conditions of design "Stops" and restate stop rules 3 and 9 for meters.
    - _Requirements: 10.1, 10.3, 10.4, 10.5, 10.6, 10.7_
  - [x] 4.3 `[AppBuilder]` Update `references/brief.md` (the `Meters` section, the `Columns` line and a filled meters example, kept domain-neutral), `references/checklist.md` (meters lines; every existing line stays) and `references/report.md` (`bad-meter-value` and what to do).
    - _Requirements: 10.2, 10.8_
  - [x] 4.4 `[QA]` Set `SKILL_CONTRACT = 2` in `e2e/generator/verify-run.mjs`, update `verify-run.test.mjs` and `runs.test.mjs` fixtures that say contract 1, add `m01` and `m02` to `e2e/generator/cases.json` (success and failure groups, `expectedMode: "meters"` for m01), and make `check-corpus.mjs` accept the new cases.
    - _Requirements: 10.1, 10.9_
  - [x] 4.5 `[AppBuilder]` Checkpoint: `pnpm check` and `node --test "e2e/generator/*.test.mjs"` pass.
    - _Requirements: 10.1, 11.1_

- [ ] 5. Proof app (T7, PR 5)
  - Depends on: groups 1 to 4 merged.
  - Done when: `git diff --stat <base> -- packages/` and `git status --porcelain -- packages/` print nothing for the run; the app is registered on the site at its own path; its tests are green; `GENERATION.md` says `generated`, mode `meters`, `Skill contract: 2`.
  - [ ] 5.1 `[AppBuilder]` Run the skill (fresh mate, contract 2) on the m01 brief; record the base commit first. The run must produce `<name>-app/` with every template file filled and no change outside it (apart from the lockfile importer entry).
    - _Requirements: 13.1, 10.3_
  - [ ] 5.2 `[AppBuilder]` Register the app on the site (path, landing page entry) as `SKILL.md` step 10 and the README "Create a new app" section describe, and add its e2e spec from the template (meters variant of task 6.1).
    - _Requirements: 13.1, 13.2_
  - [ ] 5.3 `[Curator]` Review `deck.config.ts`, `data/`, `deck.json`, `deck.report.json`, `ATTRIBUTION.md`, `boundary-words.json`; confirm the amounts and the playability numbers.
    - _Requirements: 6.3, 6.5, 10.7_
  - [ ] 5.4 `[AppBuilder]` Checkpoint: `pnpm check`, `pnpm --filter <name>-app test`, `pnpm check:boundaries`, and the proof commands of the skill's step 9 pass.
    - _Requirements: 13.1, 11.2, 11.3_

- [ ] 6. Verification (T8, PR 6)
  - Depends on: groups 1 to 5 merged; 6.1 can start after group 2.
  - Done when: a report in `~/Dev/personal/hackathons/kiroween-2026/` (written by the owner's session from QA's findings) gives the verdict "works" with no open blocker; every requirement id of this spec is covered by a passing check listed in the report.
  - [ ] 6.1 `[QA]` Extend `e2e/support` `playThrough` with an option that plays until the results heading appears (an early end counts), and add a `MODE` value to the CONFIG block of `e2e/templates/app-smoke.spec.ts` (`"cards"` keeps today's behaviour exactly; `"until-results"` uses the new option). Existing app specs stay unchanged and pass.
    - _Requirements: 13.2, 11.1_
  - [ ] 6.2 `[QA]` Proof app e2e at 390x844 and 320x568: keyboard play to the results; bars and deltas visible and labelled; lessons present and ordered; card, buttons and key hints on screen; reduced motion (`prefers-reduced-motion`) check; one early end and one normal finish by scripted choices (use a seed or `order: sequential` in a test-only run).
    - _Requirements: 8.1, 8.5, 8.6, 9.2, 9.6, 9.7, 13.2_
  - [ ] 6.3 `[QA]` Keyboard-only walkthrough and live-region check with the Playwright MCP (announcement text for a change and for an early end), plus a 7-bar fixture config rendered in a component test or a throwaway page to confirm the strip scrolls and the card stays on screen at 320x568.
    - _Requirements: 9.3, 9.5, 9.7_
  - [ ] 6.4 `[QA]` Run the generator cases m01 (success) and m02 (stop, names `deny_time`) with a fresh mate each, verify with `verify-run.mjs`, record in `docs/demo/generator-runs/` and `docs/demo/generator-tests.md`.
    - _Requirements: 10.9, 13.3_
  - [ ] 6.5 `[QA]` Compatibility proof: `git diff --stat <phase-base> -- foodsense-app traveltaste-app recycle-app` is empty; the legacy fixtures test passes; `pnpm -r --if-present deck:check` passes; load a saved session of each shipped app (recorded before the change) in the changed build and confirm it resumes.
    - _Requirements: 7.1, 7.4, 7.8, 11.2, 13.4_
  - [ ] 6.6 `[QA]` Run `pnpm check`, `pnpm build:site`, `pnpm test:e2e`, `node --test "e2e/generator/*.test.mjs"`; list the result and any open defect for the owner.
    - _Requirements: 13.2, 11.1, 11.3, 11.4, 11.6_

## Contract changes needing the Producer's approval

Per `crew.md`, the schema and the core's public API are the contract; each item below needs the Spec Architect's spec (this one) and the Producer's approval before the owner builds it.

1. `@swiperkit/schema`: third `mode` literal `"meters"` in the app config union; new exports `MeterDefSchema`, `MetersSchema`, `EndSideSchema`, types `MeterDef`, `MetersConfig`; `ResultStrategySchema` gains `meter-summary` and `lessons`; new issue codes listed in design (config and deck-versus-config).
2. `@swiperkit/schema`: optional `meters` and `lessons` on `CardSchema` (absent when unused; canonical bytes of existing decks unchanged).
3. `@swiperkit/schema`: optional `meters` and `lessons` on `CardMapSchema` (deck config), new mapping rules in `@swiperkit/data`, new drop reason `bad-meter-value` and its report counter.
4. `@swiperkit/schema`: optional `meters` and `ended` on `SessionStateSchema`, optional `meterDeltas` on `OutcomeSchema`. `format`, `kind`, `SCHEMA_VERSION` (`0.1.0`) and the storage key do not change.
5. `@swiperkit/core`: `ResultSection` gains the kinds `meter-summary` and `lessons`; `LessonLine` is exported; `Outcome` gains `meterDeltas`; `Engine` method signatures do not change.
6. `@swiperkit/ui`: `StatView.kind` gains `meter`; new copy keys (design "Copy keys added"); `contract-stub.ts` re-exports `MeterDef`, `MetersConfig`, `LessonLine`; one new token pair.
7. Skill `swiperkit-app-generator`: `contract-version` 1 to 2, the brief format (`Meters` section), new stop conditions, the playability check; `e2e/generator/verify-run.mjs` `SKILL_CONTRACT` 1 to 2.
8. Steering (Producer): `structure.md` invariants M1 to M3, `product.md`, `app-authoring.md`, task rows in the five amended specs.
9. Test enumerations: existing tests that list all modes, result kinds or drop reasons gain the new member and are the only existing tests that change (Requirement 11.1).

## Requirement coverage

Every requirement id is covered by at least one task: 1.x by 1.2, 1.4; 2.x by 1.3, 1.4, 3.1; 3.x by 1.5, 1.6; 4.x by 1.2, 1.5, 1.6; 5.1 to 5.3 by 3.1; 5.4 by 1.5; 5.5 to 5.9 by 3.3, 3.4; 6.1 to 6.3 by 1.2, 1.3, 1.8; 6.4 by 3.2; 6.5 and 6.6 by 1.8, 3.2; 7.x by 1.1, 1.3, 1.5, 1.6, 6.5; 8.x by 2.1, 2.2, 2.3, 2.5, 3.5, 6.2; 9.x by 2.1 to 2.6, 6.2, 6.3; 10.x by 4.1 to 4.4, 5.1, 6.4; 11.x by 0.2, 0.3, 1.1, 1.9, 6.5, 6.6; 12.x by 1.1, 1.7, 3.4; 13.x by 5.x and 6.x; N1 by 1.2; N2 by 1.8; N3 by 3.4; N4 by 2.4 to 2.6; N5 by 1.4, 3.1; N6 by 2.5, 3.5.
