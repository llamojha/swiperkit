Status: draft

> **Not approved.** Written by the Spec Architect for gate G2. No task in `tasks.md` may start until the owner approves this spec and the Producer sets the first line to `Status: approved`. Decisions D1 to D5 of `plan-core-and-docs.md` (meters is a third mode, 1 to 24 bars with three as the documented default, amounts in card data mapped from a CSV, lessons authored as data, optional early end) are approved and are not reopened here.

# Requirements: meters-mode

## Introduction

`meters` is a third game mode for SwiperKit, next to `classification` and `preference`. The player balances a few attribute bars (the schema allows 1 to 24, the documented default is 3). Every card carries its own change for each bar under each action (for example accept and deny). A choice moves the bars by those amounts and the player sees the amounts at once. A bar is a resource: it starts at a declared value, is clamped to a declared range and can run out. An optional rule ends the run early when a bar reaches a limit. At the end the player reads the lessons learned: one authored line per card per choice, ordered by the bar that moved most. Nothing is generated while the player plays (product rule: no model call in the swipe loop). One CSV can carry every number and every lesson line, so the generator can build such an app from a brief plus a CSV.

The mode is generic. `packages/` names no domain: a bar is a bar, whatever the app calls it. The change is additive. The two existing modes, the three shipped apps (FoodSense, TravelTaste, Which Bin), the persisted session key `swiperkit:v1:<app>:<deck>`, the session `format` literal and `SCHEMA_VERSION` stay as they are, and every saved session of an existing app still loads.

This spec changes four contracts and one skill. It amends, in the same change set, `swiper-schema` (config, card, deck map, session, outcome), `swiper-data` (map stage), `swiper-core` (effects, end rule, results, persistence), `swiper-ui` (stats, deltas, feedback, results, copy keys) and `app-generator` (skill contract version 2, brief format, stop rules). Section "Contract changes" in `tasks.md` lists each change for the Producer's approval. Design answers to the ten open questions are in `design.md`.

Glossary:

| Term | Meaning |
|---|---|
| Meter | One bar. Declared in `config.meters.items`: id, label, start, min, max, optional icon key. The word "bar" is used in player-facing copy and in this document where plain language helps; the schema says `meter` |
| Amount | A whole number a card adds to a meter when one action is chosen, for example `+15` or `-10`. Stored on the card as `meters[actionId][meterId]` |
| Applied delta | The change a meter actually made after clamping to `[min, max]`. It is what the player sees and what lessons are ordered by |
| Loss side | A limit of a meter (`min` or `max`) at which the run ends. Declared in `config.meters.endWhen.at` |
| Early end | The run ends because a meter reached a loss side while cards were still unanswered |
| Normal finish | The queue is empty and no meter reached a loss side |
| Travel | For one meter, the sum of the absolute applied deltas over all answers of the run. Ranks meters by "moved most" |
| Lesson line | An authored sentence about one choice on one card. Stored on the card as `lessons[actionId]`; the card's `explanation` is the fallback |
| Driver meter | For one answer, the meter with the largest absolute applied delta. It decides where that answer's lesson line sits in the ordering |
| Replay | Recomputing the meters from the answers, the deck and the config alone. Used to validate restored sessions and to compute lessons |

## Requirements

### Requirement 1: Mode and meter declaration

**User Story:** As an app author, I want to declare my bars in config, so that a new bar game needs no code.

#### Acceptance Criteria

1. THE SYSTEM SHALL accept `mode: "meters"` as a third member of the app config union, whose shape is the shared base (`schemaVersion`, `app`, `deck`, `actions`, `feedback`, `order`, `result`, `theme`, `copy`) plus `meters` and an optional `effects`; THE SYSTEM SHALL NOT accept `traits` or `expected` in this mode.
2. THE SYSTEM SHALL require `meters.items` with 1 to 24 entries, each `{ id, label, description?, icon?, start, min, max }`: `id` matching the action id pattern `^[a-z][a-z0-9-]{0,31}$`, `label` 1 to 40 characters, `description` up to 200, `icon` an optional key matching the same pattern (a lookup key for an app's stat icon slot, never a path or markup), and `min`, `max`, `start` whole numbers in `[-1000, 1000]`.
3. THE SYSTEM SHALL default `min` to 0, `max` to 100 and `start` to `floor((min + max) / 2)` when omitted, so that `{ id, label }` alone declares a bar from 0 to 100 starting at 50.
4. IF two meters share an id THEN THE SYSTEM SHALL return an issue with code `duplicate-meter` at the second occurrence.
5. IF `min >= max` THEN THE SYSTEM SHALL return `bad-meter-range`. IF `start` is outside `[min, max]` THEN THE SYSTEM SHALL return `start-out-of-range`.
6. THE SYSTEM SHALL accept `effects` in meters mode as a record from declared action id to an effect list, where every action may be omitted (an omitted action means an empty list); IF a key is not a declared action THEN THE SYSTEM SHALL return `effects-action-mismatch`; IF a list holds a `traits` effect THEN THE SYSTEM SHALL return `meters-traits-effect`. The other six effect primitives (`score`, `streak`, `tally`, `review`, `flag`, `custom`) keep their meaning.
7. THE SYSTEM SHALL default `feedback.timing` to `inline` in meters mode.
8. IF `order.strategy` is `adaptive` in meters mode THEN THE SYSTEM SHALL return `meters-order-adaptive`, because adaptive order reads trait exposure. `sequential`, `shuffle`, `balanced` and `custom` are allowed.
9. THE SYSTEM SHALL keep `SCHEMA_VERSION` at `0.1.0`; the change adds members and optional fields and removes or retypes nothing.

### Requirement 2: Per-card amounts and deck compatibility

**User Story:** As a content author, I want each card to carry its own change for each bar under each action, so that a card can be a real dilemma and a CSV can hold the numbers.

#### Acceptance Criteria

1. THE SYSTEM SHALL accept on a card an optional `meters` field: a record from action id to a record from meter id to a whole number in `[-1000, 1000]`.
2. WHERE a card has no `meters` field (every card of every existing deck) THE SYSTEM SHALL parse and serialise it exactly as before; `meters` SHALL NOT be added with a default value to cards that lack it.
3. WHEN `checkDeckAgainstConfig` runs on a meters-mode config THE SYSTEM SHALL return an issue for each of: a card without `meters` (`missing-meters`); an available action (the card's `actions`, else all declared actions) that has no entry (`meters-incomplete`); an entry that does not name every declared meter exactly once (`meters-incomplete`); an unknown action key (`unknown-action`); an unknown meter key (`unknown-meter`); an amount whose absolute value exceeds `max - min` of its meter (`meter-amount-out-of-range`). Every issue path points at the offending value.
4. WHEN `checkDeckAgainstConfig` runs on a config in another mode THE SYSTEM SHALL return `meters-not-allowed` for a card that carries `meters` and `lessons-not-allowed` for a card that carries `lessons`.
5. THE SYSTEM SHALL allow an entry for a declared action the card does not offer (it is never read), and SHALL treat an amount of `0` as a valid, explicit "no change"; a missing value is never read as 0.
6. THE SYSTEM SHALL keep the existing rule that every card has at least one valid action (engine invariant 1): in meters mode a card's amounts exist for each available action, so every available action resolves to a transition (invariant 2).

### Requirement 3: Value model and outcome

**User Story:** As a player, I want each bar to behave like a resource, so that a good choice feels like a trade and a bar can run low.

#### Acceptance Criteria

1. WHEN a meters-mode session is created THE SYSTEM SHALL set `state.meters[id] = start` for every declared meter.
2. WHEN an action is applied to a card in meters mode THE SYSTEM SHALL, for each declared meter in declaration order, compute `next = clamp(prev + amount, min, max)` with `amount = card.meters[actionId][meterId]`, set `state.meters[id] = next` and record the applied delta `next - prev`. All arithmetic is on whole numbers; no rounding occurs.
3. THE SYSTEM SHALL apply the action's `effects` list (the six non-trait primitives) in addition, with the existing semantics, before the meter step; the meter step does not read or change points, streak, tallies, review or flags.
4. THE SYSTEM SHALL add to `Outcome` an optional `meterDeltas: { meter, delta }[]` holding the non-zero applied deltas in declaration order; WHERE the mode is not meters THE SYSTEM SHALL leave the field absent. `Outcome.correct`, `Outcome.expected` and `Outcome.explanation` are `null` in meters mode, so no feedback path can show a lesson or an explanation during play; the card keeps its `explanation` for the lessons fallback (Requirement 5.6).
5. THE SYSTEM SHALL keep every meter inside `[min, max]` after every transition (invariant 5, extended) and SHALL normalise `-0` to `0`.
6. THE SYSTEM SHALL compute meter values with no randomness and no dependence on card order beyond the sequence of answers (invariant 6).

### Requirement 4: End rules

**User Story:** As an app author, I want a run to be able to end early when a bar runs out, so that the player's choices have stakes.

#### Acceptance Criteria

1. THE SYSTEM SHALL accept an optional `meters.endWhen: { at: Record<meterId, "min" | "max" | "both"> }` with 1 or more entries. A meter that is not listed never ends the run. WHERE `endWhen` is absent THE SYSTEM SHALL never end a run early.
2. IF a key of `endWhen.at` is not a declared meter THEN THE SYSTEM SHALL return `end-unknown-meter`. IF a listed side is already reached by `start` (for example `min` with `start == min`) THEN THE SYSTEM SHALL return `end-start-on-limit`, so that no session starts ended.
3. WHEN an action has been applied THE SYSTEM SHALL check the meters in declaration order and SHALL end the run at the first meter whose value equals a listed loss side (`min`, `max`, or either for `both`); `ended` records `{ meter, side }` of that meter only. A meter that crosses a limit through clamping counts as having reached it.
4. WHEN the run ends early THE SYSTEM SHALL leave `phase` as `feedback` (WHERE `feedback.timing` is `pause`) until the player advances, and then as `complete`; for any other timing it SHALL go to `complete` directly. In both cases `current` is `null`, the unanswered cards stay in `queue` unchanged and `ended` stays set.
5. WHEN the queue is empty and no loss side was reached THE SYSTEM SHALL complete normally with `ended` absent.
6. WHEN a run is complete THE SYSTEM SHALL return a result (invariant 4) for both an early end and a normal finish, and `progress` SHALL report `position = total` for both (invariant 3 holds: `answered <= total`).
7. THE SYSTEM SHALL accept an early end at any answer, including the first and the last card; an early end on the last card is reported as an early end (`ended` is set) because the meter reached its loss side.

### Requirement 5: Lessons as data and the result strategies

**User Story:** As a player, I want to read what my choices taught me, ordered by what mattered most, so that the end of the run explains it.

#### Acceptance Criteria

1. THE SYSTEM SHALL accept on a card an optional `lessons` field: a record from action id to a non-empty string of up to 300 characters. WHERE a card has none THE SYSTEM SHALL not add one (as for `meters`, Requirement 2.2).
2. THE SYSTEM SHALL add two result strategies, valid only in meters mode: `meter-summary` (no options) and `lessons` with `limit` a whole number in `[1, 8]`, default 3. IF either appears in another mode, or `score-summary`, `category-breakdown`, `trait-profile` or `recommend` appears in meters mode, THEN THE SYSTEM SHALL return `strategy-mode-mismatch`. `custom` stays allowed. Each strategy may appear once (`duplicate-strategy`).
3. IF the `lessons` strategy is configured and `deck.map.lessons` and `deck.map.explanation` are both absent THEN THE SYSTEM SHALL return `missing-lessons-map`.
4. WHEN the `meter-summary` strategy is computed THE SYSTEM SHALL return one section `{ kind: "meter-summary", answered, total, meters, ending }` where `meters` has one entry per declared meter in declaration order `{ id, label, start, min, max, value, travel }` and `ending` is `null` or `{ meter, label, side }`.
5. WHEN the `lessons` strategy is computed THE SYSTEM SHALL replay the answers to get each answer's applied deltas, compute each meter's travel, rank meters by travel descending with ties broken by declaration order, and for each answer pick its driver meter: the meter with the largest absolute applied delta, ties broken by better rank; an answer whose applied deltas are all zero has no driver.
6. THE SYSTEM SHALL choose each answer's line as `card.lessons[actionId]`, else `card.explanation`, else none; an answer with no line is not listed.
7. THE SYSTEM SHALL order the lines by, in this order of precedence: the line of the answer that ended the run first (only when the run ended early); then driver rank ascending, with lines that have no driver last; then absolute applied delta of the driver descending; then answer order ascending. THE SYSTEM SHALL return the first `limit` lines. Each line is `{ cardId, title, actionId, actionLabel, meter, meterLabel, delta, text, source, pinned }` where `meter` and `meterLabel` are `null` and `delta` is `0` when there is no driver, `source` is `"lesson"` or `"explanation"`, and `pinned` is true only for the line of the ending answer. The section also carries `available`, the number of answers that have a line before the limit is applied.
8. THE SYSTEM SHALL produce the same lines for the same answers regardless of how the engine instance was created (determinism), and SHALL never throw: a result over any valid state returns a section (invariant 4, extended).
9. THE SYSTEM SHALL NOT generate, translate or edit lesson text at run time.

### Requirement 6: Deck build mapping

**User Story:** As a curator, I want the CSV columns that hold the numbers and the lesson text to map into cards through `deck.config.ts`, so that the generator needs no script for them.

#### Acceptance Criteria

1. THE SYSTEM SHALL accept in `deck.map` an optional `meters`: a record from action id to a record from meter id to a source, where a source is a field path or `{ const: n }` with `n` a whole number in `[-1000, 1000]`; and an optional `lessons`: a record from action id to a value source (field path, template or const).
2. IF the config is in meters mode THEN `deck.map.meters` SHALL be required and SHALL name every declared action and every declared meter under it; otherwise THE SYSTEM SHALL return `missing-meters-map` (absent) or `meters-map-incomplete` (a pair is missing). IF a key is not declared THEN THE SYSTEM SHALL return `unknown-action` or `unknown-meter`. IF `meters` or `lessons` appears in `deck.map` in another mode THEN THE SYSTEM SHALL return `meters-map-wrong-mode`.
3. WHEN the deck build maps a record THE SYSTEM SHALL read each source from the raw record and require a finite whole number in `[-1000, 1000]`; IF a value is missing, not a number or not whole THEN THE SYSTEM SHALL drop the record with the new drop reason `bad-meter-value` and name the field path, never read it as 0.
4. WHEN the deck build maps a record THE SYSTEM SHALL write `meters` and (for each non-empty mapped lesson text) `lessons` on the card; a missing or empty lesson cell leaves that action without an entry and does not drop the card. A lesson over 300 characters follows the existing `invalid-card` drop.
5. THE SYSTEM SHALL keep the build deterministic (invariant 9): the same config, data and seed give a byte-identical `deck.json`, and `deck.report.json` counts `bad-meter-value` drops like any other reason.
6. THE SYSTEM SHALL read CSV numbers as the existing CSV reader already does (numeric-looking cells become numbers, empty cells are omitted); no change to the reader is needed.

### Requirement 7: Persistence and backward compatibility

**User Story:** As a returning player of any existing app, I want my saved session to load exactly as before, and as a player of a meters app I want my run to resume.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep the storage key `swiperkit:v1:<appId>:<deckId>`, the snapshot `kind`, the state `format: 1` and `SCHEMA_VERSION` unchanged.
2. THE SYSTEM SHALL add to `SessionState` two optional fields: `meters` (record from meter id to number) and `ended` (`{ meter, side: "min" | "max" }`). WHERE the mode is not meters THE SYSTEM SHALL never write either field, so the serialised state of an existing app is byte-identical to the one produced before this change.
3. WHERE a meters-mode session is created THE SYSTEM SHALL write `meters` always and `ended` only after an early end (never as `null` or `undefined`).
4. WHEN a saved snapshot of an existing app (no `meters`, no `ended`) is restored THE SYSTEM SHALL load it and SHALL serialise it back to the same bytes.
5. WHEN a meters-mode snapshot is restored THE SYSTEM SHALL replay the answers and reject the snapshot (`invalid-serialized-state`) unless the stored `meters` equal the replay, every value lies in `[min, max]`, no answer before the last leaves a listed meter on a listed side, `ended` is present exactly when the last answer does (and then names the first such meter in declaration order), and a `complete` snapshot with `ended` set may have a non-empty `queue` but no `current`. A `complete` snapshot without `ended` still needs an empty queue.
6. WHEN a snapshot has `meters` or `ended` and the config is not meters mode THE SYSTEM SHALL reject it as `invalid-serialized-state`.
7. WHEN a meters-mode state is serialised and restored THE SYSTEM SHALL produce an equal state (invariant 7).
8. THE SYSTEM SHALL leave `deckFingerprint` unchanged for every existing `deck.json`: `meters` and `lessons` are absent from those decks, and the canonical serialisation of a card without them does not change.

### Requirement 8: Result screen and visible changes

**User Story:** As a player, I want to see how much each bar moved after every choice and a clear end screen, so that cause and effect are obvious.

#### Acceptance Criteria

1. WHEN a choice has been made in meters mode THE SYSTEM SHALL show, on each bar that moved, the applied delta as a signed whole number ("+12", true minus "−8") for the existing delta hold time, using the same delta view as preference mode, and SHALL update the bar fill and value at once.
2. THE SYSTEM SHALL show the delta, never the requested amount: a bar clamped at a limit shows the smaller applied change; a bar that did not move shows nothing.
3. THE SYSTEM SHALL colour a delta by safety, never by colour alone: a delta that moves a bar toward a listed loss side is "bad", away from a listed loss side is "good", and a bar with no loss side or with `both` is "neutral"; the sign and the words in the live announcement carry the same information.
4. WHERE `feedback.timing` is `inline` or `pause` THE SYSTEM SHALL show one feedback line naming the bars that rose and fell (existing `feedback.up` and `feedback.down` copy); it SHALL NOT show the lesson line during play, so the lesson is not spoiled. WHERE the timing is `end` or `none` THE SYSTEM SHALL show no line.
5. WHEN the run is complete THE SYSTEM SHALL render the `meter-summary` section (the heading for a normal finish or for an early end, the final value of each bar against its start and range, and which bar ended the run) and the `lessons` section (each line with the card title, the choice made, the driver bar and its applied delta, and the text), in config order.
6. WHEN the run ended early THE SYSTEM SHALL say which bar reached which limit in plain words, using a copy key the app may override per bar and side.
7. WHERE the `lessons` section has no lines THE SYSTEM SHALL show a designed empty line, never a blank block.
8. THE SYSTEM SHALL NOT preview the effect of a drag on the bars in meters mode (no marks, no live line); the choice is made without seeing the numbers.

### Requirement 9: Bars layout, accessibility and copy

**User Story:** As a player on a small phone or with assistive technology, I want the bars readable and every change announced, so that the game is playable without sight of the animation.

#### Acceptance Criteria

1. THE SYSTEM SHALL show one stat per declared meter in the stat row, each with an icon (the app's icon slot keyed by `icon`, else the default gauge), the current value and the visible label, always on screen, never an icon alone. The default stats of meters mode are the declared meters; no points, streak or remaining counters.
2. THE SYSTEM SHALL show 1 to 6 bars in one row with no horizontal scroll at 320 px, with the card, the action buttons and the key hints still fully on screen at 390x844 and 320x568.
3. WHERE a config declares 7 to 24 bars THE SYSTEM SHALL keep the same row, make it a horizontal scroll strip with scroll snap, keep every stat focusable and scroll a focused stat into view; the strip SHALL NOT wrap and push the card down.
4. THE SYSTEM SHALL mark a listed loss side on the gauge with a shape (a tick at that end), not by colour alone, and the screen-reader sentence of a bar SHALL name its value, its range and its loss side when it has one.
5. WHEN a choice is made THE SYSTEM SHALL announce through the existing polite live region the card, the action and each applied change ("Trust up 20. Time down 15"), and WHEN the run ends early SHALL append which bar reached which limit; WHEN the run ends normally SHALL use the existing last-card announcement.
6. UNDER `prefers-reduced-motion` THE SYSTEM SHALL set the bar fill without a transition, SHALL NOT pulse, and SHALL remove the delta after the hold time without a fade (existing behaviour of the stat row).
7. THE SYSTEM SHALL keep every action reachable by swipe, by button and by keyboard (unchanged), and SHALL keep the focus order: stats, card, action buttons.
8. THE SYSTEM SHALL read every player-facing string from copy keys (design "Copy keys"), all with plain English defaults and overridable in `config.copy` and in the Haunted variant, with no engine terms and no emoji.
9. THE SYSTEM SHALL reach WCAG AA contrast for every new token pair in the neutral and the Haunted variant (`packages/ui/src/tokens/required-pairs.json`).

### Requirement 10: Generator and brief format

**User Story:** As someone who has a brief and a CSV, I want the Kiro skill to build a meters app and to stop with a clear reason when the CSV cannot carry the game.

#### Acceptance Criteria

1. THE SYSTEM SHALL raise the skill's `contract-version` from 1 to 2 and SHALL record `Skill contract: 2` in new `GENERATION.md` files; the verifier constant `SKILL_CONTRACT` SHALL follow.
2. THE SYSTEM SHALL add to the brief format (`references/brief.md`) a `Meters` section, required when the Decision names `meters` mode: a table `Id | Label | Start | Min | Max | Ends the run at` with 1 to 6 rows (three recommended), where `Ends the run at` is `min`, `max`, `both` or `none`; and a `Columns` line giving the CSV column for each amount and each lesson, defaulting to `<action>_<meter>` for amounts, `lesson_<action>` for lesson lines and `note` for the fallback explanation.
3. THE SYSTEM SHALL make the generator choose `meters` mode only when the Decision says the player balances bars and the sample carries a numeric column for every action-by-meter pair; IF the Decision asks for bars but a column is missing, or a column is not numeric in at least 95 percent of records, or any value is not a whole number THEN THE SYSTEM SHALL stop with `needs-input` naming the missing or bad columns.
4. THE SYSTEM SHALL stop with `needs-input` when the Meters section is missing or has an invalid row, when more than 6 bars are asked for (the default UI shows 6; see design Q9), when fewer than 80 percent of the sample's records have a lesson line (own or fallback) for every action, or when an `Ends the run at` side is already the start value.
5. THE SYSTEM SHALL stop with `core-gap` (ADR 0002 stage `effects` or `result`, described without domain words) when the brief needs an amount computed from other fields or from earlier choices, a loss rule over several bars together, a bar derived from other bars, or a lesson that depends on a combination of choices.
6. THE SYSTEM SHALL never write lesson text or amounts itself (stop rule 3 stands): numbers and lesson lines come from the sample; the generator writes only copy (prompt, hints, headings, ending lines).
7. THE SYSTEM SHALL add to the build loop a playability check with the real engine: three scripted runs (always the first action, always the second, alternating); log the card index at which each ends (or "finished"); IF any run ends before card 4 THEN `needs-input` ("amounts too harsh") after the iteration budget; the check never changes amounts.
8. THE SYSTEM SHALL add the checklist lines for meters mode (mode, bars table, column map, playability numbers, lesson coverage) and SHALL keep every existing line.
9. THE SYSTEM SHALL add two generator test cases: one success (m01, a meters brief and CSV; expected `generated`, mode `meters`) and one stop (m02, the same brief with one amount column removed; expected `needs-input` naming the column), both verified by `verify-run.mjs`.

### Requirement 11: Existing modes and apps unchanged; packages domain-free

**User Story:** As the owner, I want the third mode to add nothing to the risk of the two shipped modes.

#### Acceptance Criteria

1. THE SYSTEM SHALL pass the existing test suites of `packages/schema`, `packages/core`, `packages/data` and `packages/ui` and of FoodSense, TravelTaste and Which Bin without editing any existing test, except where a test enumerates the full list of modes, result kinds or drop reasons and must name the new member.
2. THE SYSTEM SHALL leave `foodsense-app/`, `traveltaste-app/` and `recycle-app/` (Which Bin) byte-identical: no change to their `deck.json`, `deck.report.json`, configs or slots, and `pnpm -r --if-present deck:check` still passes.
3. THE SYSTEM SHALL contain no application-domain word in `packages/` (identifiers, messages, fixtures, comments); fixtures use neutral ids such as `alpha`, `beta`, `gamma`. `pnpm check:boundaries` passes.
4. THE SYSTEM SHALL import no React or Next.js in `@swiperkit/core`, `@swiperkit/schema` or `@swiperkit/data`, and no `eval` or code string anywhere.
5. THE SYSTEM SHALL NOT hard-code a swipe direction to a meaning: "accept" and "deny" are action ids and labels an app chooses, and the engine never reads them.
6. THE SYSTEM SHALL need no new runtime dependency.

### Requirement 12: Invariants covered by tests

**User Story:** As the QA mate, I want every engine invariant restated for meters and covered by a property test, so that the new mode is held to the same bar as the others.

#### Acceptance Criteria

1. Invariant 1 (every card has at least one valid action) and 2 (every declared action resolves to a valid transition): for any generated meters config and deck, every available action of every card applies without error.
2. Invariant 3 (progress never exceeds deck length): for any sequence of actions and advances, `answered <= total`, including after an early end.
3. Invariant 4 (a completed deck always produces a result): for any run, early or normal, `getResult` returns a section list with `meter-summary` and `lessons` that never throws.
4. Invariant 5 (scores inside range), extended: after every transition each meter satisfies `min <= value <= max`.
5. Invariant 6 (determinism): the same seed and answer sequence give the same state, outcomes, lines and result.
6. Invariant 7 (lossless persistence): serialise then restore equals the state, at every step of a run, including after an early end; and a stored `meters` value that differs from the replay is rejected.
7. Invariant 8 (rule evaluation is total) is untouched; invariant 9 (deck build is deterministic) holds with `map.meters` and `map.lessons`.
8. THE SYSTEM SHALL add three meters properties: **M1** with no `endWhen` a run always finishes with every card answered; **M2** an early end happens exactly when an answer leaves a listed meter on a listed side, and never earlier; **M3** the ordered lesson lines are a function of the answers alone and are a subset of the answers' available lines, at most `limit`, and the pinned line is first when and only when the run ended early.
9. THE SYSTEM SHALL include a golden test with the worked example of `design.md`, giving the exact bars, ending and lesson lines of the two scripted runs.
10. THE SYSTEM SHALL include legacy-session fixtures recorded from the unmodified engine (one classification, one preference, in the states answering, feedback and complete) that restore and re-serialise byte-identically after this change.

### Requirement 13: Proof and verification

**User Story:** As the owner, I want the third app to prove the claim "one skeleton, no rebuild", and the checks to show nothing else changed.

#### Acceptance Criteria

1. THE SYSTEM SHALL have a third app generated by the skill (contract version 2) from a brief and a CSV in meters mode, with `git diff --stat <base> -- packages/` empty for that run, registered on the site at its own path.
2. THE SYSTEM SHALL pass `pnpm check`, `pnpm build:site`, `pnpm test:e2e` and the generator tool tests, with an e2e spec for the proof app at 390x844 and 320x568 that plays with the keyboard until the results screen (an early end is a valid way to reach it), checks the bars, the deltas and the lessons, and checks that the page fits.
3. THE SYSTEM SHALL record the generator runs m01 and m02 in `docs/demo/generator-tests.md`.
4. THE SYSTEM SHALL show no difference in `git diff --stat <phase-base> -- foodsense-app traveltaste-app recycle-app` after all groups land.

## Non-functional requirements

| Id | Requirement |
|---|---|
| N1 | THE SYSTEM SHALL add no runtime library; Zod stays schema-only, gestures stay Pointer Events, motion stays CSS transforms. |
| N2 | Every parse, check, replay and result function SHALL be total: it returns a value for any input and never throws. |
| N3 | Replay and lesson ordering SHALL cost O(answers x meters) with at most 1000 answers x 24 meters, so a result never needs more than a few milliseconds. |
| N4 | THE SYSTEM SHALL contain no application-domain words in `packages/`, and no emoji anywhere in UI, copy, docs or fixtures. |
| N5 | New issue and drop codes SHALL be stable machine-readable strings, listed in `design.md`, each covered by one failing and one passing test. |
| N6 | Player-facing and author-facing text SHALL be English. |

## Engine invariants touched by this spec

| Invariant (structure.md) | Meters guarantee | Requirement |
|---|---|---|
| 1. Every card has at least one valid action | amounts exist for every available action | 2.3, 2.6, 12.1 |
| 2. Every declared action resolves to a valid transition | each action applies amounts and effects with no error | 3.2, 12.1 |
| 3. Progress never exceeds deck length | early end keeps `answered <= total` | 4.6, 12.2 |
| 4. A completed deck always produces a result | early and normal ends both produce sections | 4.6, 5.8, 12.3 |
| 5. Preference scores stay inside their declared range | meters stay in `[min, max]` | 3.5, 12.4 |
| 6. Same input sequence, same result | whole-number arithmetic, ordered tie-breaks | 3.6, 5.8, 12.5 |
| 7. Serialize then restore is lossless | optional fields, replay check | 7.5, 7.7, 12.6 |
| 8. Rule evaluation is total | not touched | 11.1 |
| 9. Deck build is deterministic | `map.meters`, `map.lessons` are pure reads | 6.5, 12.7 |
