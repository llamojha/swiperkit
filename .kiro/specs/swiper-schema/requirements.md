Status: approved

> **Amendment 2026-11-02** (Producer-approved, raised by swiper-data D2, D4, D5, D6). Additive; the spec stays approved and task groups 1–2 are unchanged. Adds Requirement 13.4–13.5 (`stringifyCanonical`), 7.10–7.11 (cross-field codes `records-at-format`, `catalog-balance-by-expected`), clarifies 7.8 (`catalog.input`), and adds Requirement 16 (`arbRecordFor(config)`). Tasks: group 3 (3.5–3.7) and group 5 (5.6–5.7). `SCHEMA_VERSION` stays `0.1.0`: no field is added, removed or retyped, and nothing has been released.

# Requirements: swiper-schema

## Introduction

`@swiperkit/schema` is the contract between apps, the deck build (`@swiperkit/data`) and the engine (`@swiperkit/core`). It defines, as Zod schemas with inferred TypeScript types, the app config (`swiper.config.ts`), the deck config (`deck.config.ts`: map and select), cards, `deck.json`, the rule language, actions, expected rules, effect primitives, order and result strategy configs, the theme reference, named-function references and the persisted session snapshot. Source of truth for semantics: `docs/decisions/0002-from-dataset-to-game.md` (ADR 0002). Engine semantics live in the `swiper-core` spec.

Glossary:

| Term | Meaning |
|---|---|
| App config | The object exported by an app's `swiper.config.ts`, validated by `AppConfigSchema` |
| Deck config | The object exported by `deck.config.ts` (map, select), nested in the app config as `deck` |
| Deck | The parsed content of `deck.json` |
| Field path | A dotted string addressing a value inside a record or card (`a.b.0.c`) |
| Issue | A validation error `{ code, path, message }` |
| Named function | A custom effect, selector or result the app registers and the config references by name |

## Requirements

### Requirement 1: Schema versioning

**User Story:** As an app author, I want every config and deck to declare the schema version it targets, so that an incompatible file fails loudly instead of misbehaving.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `SCHEMA_VERSION` as a semver string literal.
2. THE SYSTEM SHALL require a `schemaVersion` field on the app config, the deck and the session snapshot.
3. WHEN `schemaVersion` has the same major and minor as `SCHEMA_VERSION` (any patch) THE SYSTEM SHALL accept it while the major is 0, and WHEN the major is 1 or higher THE SYSTEM SHALL accept any version with the same major and a minor less than or equal to the current minor.
4. IF `schemaVersion` is outside the accepted range THEN THE SYSTEM SHALL return an issue with code `unsupported-schema-version` at path `["schemaVersion"]`.

### Requirement 2: Non-throwing parse API

**User Story:** As the engine and the deck build, I want validation to return typed values or a list of issues, so that a bad file never crashes the app or the build.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `parseAppConfig`, `parseDeckConfig`, `parseDeck` and `parseSessionSnapshot`, each taking `unknown` and returning `ParseResult<T>`.
2. WHEN input is valid THE SYSTEM SHALL return `{ ok: true, value }` where `value` has all defaults applied.
3. WHEN input is invalid THE SYSTEM SHALL return `{ ok: false, issues }` with at least one issue, and every issue SHALL carry a `path` that points at the offending value.
4. THE SYSTEM SHALL NOT throw from any `parse*` function for any input, including cyclic objects, `null`, functions and very deep nesting.
5. THE SYSTEM SHALL export the underlying Zod schemas so that callers can compose them.

### Requirement 3: Actions

**User Story:** As a player, I want every action to have a plain label, a direction, a key and a button, so that I can play by swipe, keyboard or click.

#### Acceptance Criteria

1. THE SYSTEM SHALL require 2 to 4 actions per app config.
2. THE SYSTEM SHALL require each action to have `id` (semantic id matching `^[a-z][a-z0-9-]{0,31}$`), a non-empty `label`, a `direction` in `left | right | up | down`, and a non-empty `key`.
3. IF two actions share an `id`, a `direction` or a `key` THEN THE SYSTEM SHALL return an issue at the second occurrence.
4. IF an action `key` is `Enter`, ` ` (Space), `Tab` or `Escape` THEN THE SYSTEM SHALL return an issue with code `reserved-key`, because those keys drive focus and the feedback "Next" control.
5. THE SYSTEM SHALL NOT attach meaning to a direction; game logic SHALL reference actions only by `id`.

### Requirement 4: Modes and effects

**User Story:** As an app author, I want to declare the game mode and the effect of each outcome as data, so that classification and preference apps run on the same engine with no app code.

#### Acceptance Criteria

1. THE SYSTEM SHALL require `mode` to be `classification` or `preference` and SHALL discriminate the app config on it; there is no `quiz` mode (a quiz is `classification` with `feedback.timing: "pause"`, ADR 0002).
2. WHEN `mode` is `classification` THE SYSTEM SHALL require `expected` and `effects: { onCorrect, onWrong }`.
3. WHEN `mode` is `preference` THE SYSTEM SHALL require a `traits` declaration with a non-empty `traits.items` list and `effects` as a record whose keys are exactly the declared action ids; IF a declared action has no entry or an entry names an undeclared action THEN THE SYSTEM SHALL return an issue.
4. THE SYSTEM SHALL accept as effects only these single-key objects: `{ score: number }`, `{ streak: "increment" | "reset" }`, `{ tally: FieldPath }`, `{ review: true }`, `{ traits: number }`, `{ flag: string }`, `{ custom: FunctionName, args?: JsonValue }`.
5. IF a `traits` coefficient is outside `[-1, 1]`, or the sum of `traits` coefficients within one effect list is outside `[-1, 1]`, THEN THE SYSTEM SHALL return an issue (code `traits-sum-out-of-range` for the sum). The value is a coefficient, not a sign: `{ traits: -0.5 }` is valid. The bound keeps the ADR 0002 normalisation inside 0..1 (swiper-core design, Range).
6. IF an effect object has zero keys, more than one primitive key, or an unknown key THEN THE SYSTEM SHALL return an issue.

### Requirement 5: Rule language

**User Story:** As an app author or Kiro, I want a small JSON rule language, so that I can filter records and derive expected answers safely without code strings.

#### Acceptance Criteria

1. THE SYSTEM SHALL define `Rule` as either a condition `{ field: FieldPath, <op>: operand }` with exactly one operator from `eq`, `in`, `lt`, `gt`, `between`, `exists`, `contains`, or a combinator `{ all: Rule[] }`, `{ any: Rule[] }`, `{ not: Rule }`.
2. THE SYSTEM SHALL type operands as: `eq` and `contains` a JSON primitive; `in` a non-empty array of JSON primitives; `lt` and `gt` a finite number; `between` a tuple `[min, max]` of finite numbers with `min <= max`; `exists` a boolean.
3. IF a rule nests deeper than `MAX_RULE_DEPTH` (8) or a combinator holds more than 32 children THEN THE SYSTEM SHALL return an issue with code `rule-too-complex`.
4. THE SYSTEM SHALL accept a field path only if it matches `^[A-Za-z_$][A-Za-z0-9_$-]*(\.[A-Za-z0-9_$-]+)*$` and no segment is `__proto__`, `prototype` or `constructor`.
5. THE SYSTEM SHALL represent every rule as plain data; no schema field SHALL accept a function or a code string to be evaluated (supports invariant 8; evaluation semantics in swiper-core).

### Requirement 6: Expected answers

**User Story:** As an author of a classification app over an unlabelled dataset, I want ordered rules that derive each card's expected action from mapped fields, so that I don't hand-label cards and no card is shown with a guessed answer.

#### Acceptance Criteria

1. THE SYSTEM SHALL accept `expected` as either `{ from: "card" }` (cards carry `expected` from the map) or `{ rules: ExpectedRule[], otherwise: "skip-card" }` with 1 to 64 rules.
2. THE SYSTEM SHALL require each `ExpectedRule` to be `{ when: Rule, action: ActionId }` and IF `action` is not a declared action id THEN THE SYSTEM SHALL return an issue.
3. WHEN `expected` is `{ from: "card" }` THE SYSTEM SHALL require `deck.map.expected` to be set.
4. THE SYSTEM SHALL document that rules are evaluated in order over the mapped card and the first match wins (swiper-core Requirement 7).

### Requirement 7: Deck config (map and select)

**User Story:** As a curator, I want to declare how raw records become cards and which cards make the deck, so that a new dataset becomes a deck through config alone.

#### Acceptance Criteria

1. THE SYSTEM SHALL define `DeckConfig` as `{ id, input, map, select, catalog? }`.
2. THE SYSTEM SHALL require `map.id` (a field path), `map.title` (a value source) and `map.source` (`{ dataset, idField, url? }`), and SHALL accept optional `description`, `explanation`, `image: { src, alt }`, `glyph`, `category`, `tags`, `traits`, `meta` and `expected`.
3. THE SYSTEM SHALL define a value source as a field path, `{ template: string }` with `{path}` placeholders, or `{ const: JsonPrimitive }`.
4. THE SYSTEM SHALL define a trait source as one of four forms: `{ field: FieldPath, scale: [from, to] }`, `{ fields: [a, b], combine: "difference", scale: [from, to] }`, `{ fields: [a, b, …], combine: "mean", scale: [from, to] }`, or `{ const: number }` in `[0, 1]`. Requirements 7.12 to 7.16 define the first three (amendment 2026-11-02, ADR 0002 stage 1).
5. IF `map.traits` names a trait not declared in the app config's `traits.items` THEN THE SYSTEM SHALL return an issue at that key.
6. THE SYSTEM SHALL define `select` as `{ filter?: Rule, balanceBy?: "expected" | FieldPath, size: integer 1..1000, seed: integer 0..2^32-1, dedupeBy?: FieldPath }`, and SHALL document that `filter` paths address the **raw record** while `balanceBy` and `dedupeBy` paths address the **mapped card** (ADR 0002 stage 2; executed by swiper-data).
7. IF `select.balanceBy` is `"expected"` and the mode is not `classification` THEN THE SYSTEM SHALL return an issue.
8. THE SYSTEM SHALL accept an optional `catalog: { input, map: CatalogMap, select?: Select }` for recommendation items, where `catalog.input` is an `Input` of its own (read independently of the deck's `input`), `CatalogMap` requires `id`, `title`, `source` and a non-empty `traits`, and `catalog.select` makes `size` and `seed` optional; the build writes the result to `deck.catalog`, which the `recommend` result reads.
9. THE SYSTEM SHALL accept `map.image` either as `{ src, alt }` (two value sources) or as a single value source, which is shorthand for `{ src: <source>, alt: { const: "" } }` (decorative, because the card title carries the meaning; matches the ADR 0002 map example).
10. IF `input.recordsAt` (deck or catalog) is set and that input's `format` is not `json` THEN THE SYSTEM SHALL return an issue with code `records-at-format` at the `recordsAt` path.
11. IF `catalog.select.balanceBy` is `"expected"` THEN THE SYSTEM SHALL return an issue with code `catalog-balance-by-expected` at `["catalog", "select", "balanceBy"]` (catalog items never carry an expected answer). Both checks belong to `DeckConfigSchema`, so `parseDeckConfig` reports them at these paths and `parseAppConfig` reports them under `["deck", …]`.
12. THE SYSTEM SHALL accept `scale: [from, to]` with finite `from` and `to` and `from != to`, where `from` maps to weight 0 and `to` maps to weight 1. `from > to` is valid and means the weight falls as the value rises. Every config with `from < to` that parsed before this amendment SHALL parse unchanged and keep its meaning.
13. IF `scale` has `from == to`, a non-finite bound, or a length other than 2 THEN THE SYSTEM SHALL return an issue with code `bad-scale` at the `scale` path of that trait source (`["…", "traits", <trait>, "scale"]`), whose message states the reason.
14. THE SYSTEM SHALL accept `{ fields, combine: "difference", scale }` only with exactly two field paths `[a, b]` (value = `a - b`), and `{ fields, combine: "mean", scale }` only with 2 to 8 field paths (value = arithmetic mean). Each entry SHALL satisfy `FieldPathSchema`.
15. IF `fields` has a length that `combine` does not allow THEN THE SYSTEM SHALL return an issue with code `bad-fields-count` at the `fields` path; IF `combine` is anything other than `"difference"` or `"mean"` THEN THE SYSTEM SHALL return an issue at the `combine` path (code `unknown-combine`).
16. THE SYSTEM SHALL reject a trait source that mixes keys of different forms (`field` with `fields`, `combine` without `fields`, `const` with anything else, a missing `scale`, or any unknown key) with an issue at the trait source's path. There is no expression language, no operator other than `difference` and `mean`, and no per-field scale.
17. THE SYSTEM SHALL keep the shape of `Card.traits` (Requirement 8.2) and `deck.json` unchanged: only the config grows, so a deck built with any trait form still parses with the same `DeckSchema`. These rules apply identically to `map.traits` and `catalog.map.traits`.

### Requirement 8: Cards and deck.json

**User Story:** As the engine and the UI, I want one canonical card and deck shape, so that every app's deck renders and plays the same way.

#### Acceptance Criteria

1. THE SYSTEM SHALL define `Card` with required `id`, `title`, `source: { dataset, id, url? }`, and defaults `tags: []`, `traits: {}`, `meta: {}`, plus optional `description`, `explanation`, `image: { src, alt }`, `glyph`, `category`, `expected`, `actions`.
2. THE SYSTEM SHALL require every card trait weight to be a finite number in `[0, 1]`.
3. WHEN a card declares `actions` THE SYSTEM SHALL require it to be a non-empty list of unique action ids (supports invariant 1).
4. THE SYSTEM SHALL define `Deck` as `{ schemaVersion, id, cards, catalog?, build? }` with 0 to 1000 cards; an empty deck SHALL be valid so the UI can render its empty state.
5. IF two cards, or two catalog items, share an `id` THEN THE SYSTEM SHALL return an issue at the second occurrence.
6. THE SYSTEM SHALL define `CatalogItem` as `{ id, title, description?, image?, traits, source }` with a non-empty `traits` record.
7. THE SYSTEM SHALL require `image.alt` to be present; an empty string SHALL mean decorative.

### Requirement 9: Deck and config compatibility

**User Story:** As the engine, I want one check that a deck fits an app config, so that a session never starts on a deck it cannot play.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `checkDeckAgainstConfig(deck, config): Issue[]`, returning `[]` when compatible.
2. IF a card's `actions` names an undeclared action THEN THE SYSTEM SHALL return an issue at that card (supports invariant 1).
3. WHEN `mode` is `classification` and a card has no `expected`, or its `expected` is not among the card's available actions, THE SYSTEM SHALL return an issue at that card (supports invariant 2).
4. IF a card or catalog item carries a trait not declared in `config.traits.items` THEN THE SYSTEM SHALL return an issue.
5. WHEN `config.result` includes `recommend` and the deck has no non-empty `catalog` THE SYSTEM SHALL return an issue.
6. IF `deck.id` differs from `config.deck.id` THEN THE SYSTEM SHALL return an issue.

### Requirement 10: Order and result strategy configs

**User Story:** As an app author, I want to pick an order strategy and one or more result strategies by name, so that the run-time behaviour is configurable without code.

#### Acceptance Criteria

1. THE SYSTEM SHALL accept `order` as one of `{ strategy: "sequential" }`, `{ strategy: "shuffle", seed? }`, `{ strategy: "balanced", by?: FieldPath }`, `{ strategy: "adaptive", seed? }`, `{ strategy: "custom", name: FunctionName }`.
2. THE SYSTEM SHALL accept `result` as a list of 1 to 4 entries, each one of `score-summary`, `category-breakdown`, `trait-profile`, `recommend`, `custom`, with no strategy other than `custom` repeated.
3. IF `score-summary` or `category-breakdown` appears in a `preference` config, or `trait-profile` or `recommend` appears in a `classification` config, THEN THE SYSTEM SHALL return an issue with code `strategy-mode-mismatch`.
4. WHEN `category-breakdown` uses `by` (default `"category"`) THE SYSTEM SHALL require a `{ tally: by }` effect in `onCorrect` or `onWrong`.
5. WHEN `trait-profile` is configured THE SYSTEM SHALL require `archetypes` to have exactly one non-empty name per declared trait, a non-empty `fallback`, `blendGap` in `[0, 1]` (default 0.1), and `blends` keys of the form `"<a>+<b>"` with `a` declared before `b`.
6. THE SYSTEM SHALL accept `recommend` with `topN` integer 1..10 (default 3).

### Requirement 11: Feedback, theme reference and copy

**User Story:** As a designer, I want the app config to declare feedback timing, a theme reference and the app's own words, so that the two apps feel like different products.

#### Acceptance Criteria

1. THE SYSTEM SHALL accept `feedback.timing` as `pause | inline | end | none`, defaulting to `pause` in classification and `inline` in preference.
2. THE SYSTEM SHALL require `theme: { id, variants? }` where each variant is `{ id, label }` with unique ids; the theme tokens themselves live in the app's `theme.css`, not in the schema.
3. THE SYSTEM SHALL require `app: { id, name, instruction, description? }`, where `instruction` is the one-line "what to do" text on the first screen.
4. THE SYSTEM SHALL accept an optional `copy: Record<string, string>` whose keys are defined by the swiper-ui spec.
5. THE SYSTEM SHALL accept `traits` as `{ prior?, items }` and require each entry of `traits.items` to be `{ id, label, description? }` with unique ids matching the action-id pattern, 1 to 24 entries in preference and 0 to 24 in classification (where `traits` itself is optional).
6. THE SYSTEM SHALL accept `traits.prior` as a finite number `>= 0` and, WHEN it is omitted, SHALL default it to `1` (the neutral pseudo-exposure of the ADR 0002 trait score; semantics in swiper-core Requirement 10).
7. IF `traits.prior` is negative, `NaN`, infinite or not a number THEN THE SYSTEM SHALL return an issue at path `["traits", "prior"]`.

### Requirement 12: Named-function references

**User Story:** As an app author, I want to reference custom effects, selectors and results by name, so that the core can call app logic without importing app code.

#### Acceptance Criteria

1. THE SYSTEM SHALL accept a function name only if it matches `^[a-z][a-zA-Z0-9-]{0,47}$`.
2. THE SYSTEM SHALL export `collectFunctionRefs(config): { effects: string[]; selectors: string[]; results: string[] }`, each sorted and de-duplicated.
3. THE SYSTEM SHALL NOT accept a function value anywhere in the config; references are names only.

### Requirement 13: Canonical deck serialisation

**User Story:** As the deck build, I want one canonical way to write `deck.json`, so that the same input gives a byte-identical file (supports invariant 9).

#### Acceptance Criteria

1. THE SYSTEM SHALL export `stringifyDeck(deck): string` producing JSON with object keys sorted by code point, arrays in their given order, 2-space indentation and a trailing newline.
2. WHEN `stringifyDeck` is applied to two decks that are deep-equal THE SYSTEM SHALL return identical strings.
3. WHEN the output of `stringifyDeck(d)` is parsed by `parseDeck` THE SYSTEM SHALL return a value deep-equal to `d`.
4. THE SYSTEM SHALL export `stringifyCanonical(value: JsonValue): string` with the same rules as 13.1, and SHALL define `stringifyDeck(d)` as `stringifyCanonical(d)`, so that the deck build's report and dedupe keys use the same canonical form.
5. WHEN `stringifyCanonical` is applied to two deep-equal JSON values THE SYSTEM SHALL return identical strings, and `JSON.parse(stringifyCanonical(v))` SHALL deep-equal `v`.

### Requirement 14: Inferred types and authoring helpers

**User Story:** As a TypeScript author, I want types inferred from the schemas and typed `define*` helpers, so that configs get editor checking and types never drift from validation.

#### Acceptance Criteria

1. THE SYSTEM SHALL export every public type as `z.output<typeof XSchema>` (or `z.input` for `*Input` types); no public type SHALL be written by hand, except a recursive `Rule` type if Zod cannot infer it, in which case a type-level test SHALL prove it equals the schema's inferred type.
2. THE SYSTEM SHALL export `defineAppConfig` and `defineDeckConfig` as identity functions typed with the input types, so that defaults stay optional in authored files.
3. THE SYSTEM SHALL contain no `any` in its public API.

### Requirement 15: Persisted session snapshot

**User Story:** As the engine, I want the stored session format validated at load, so that corrupted or old `localStorage` data can't corrupt a session.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `SessionSnapshotSchema` describing `{ kind: "swiperkit-session", schemaVersion, fingerprint, state }` with the `SessionState` shape defined in swiper-core design.
2. IF a snapshot has extra keys, non-finite numbers or the wrong `kind` THEN THE SYSTEM SHALL return an issue.

### Requirement 16: Config-aware record arbitrary

**User Story:** As the deck build's property tests, I want raw records generated over the field paths a config actually reads, so that a meaningful share of generated records become cards instead of being dropped as `missing-id`.

#### Acceptance Criteria

1. THE SYSTEM SHALL export `arbRecordFor(config: AppConfig, options?: { section?: "deck" | "catalog" })` from `@swiperkit/schema/testing`, generating plain JSON objects whose keys cover every field path the section reads from the raw record: map value sources (including template placeholders), trait sources, `source.idField`, `source.url` and `select.filter` conditions.
2. THE SYSTEM SHALL make each read path independently present or absent, and when present draw values of the kinds the stage can meet (non-empty and blank strings, finite numbers, booleans, `null`, arrays of strings for `tags`), so that both kept and dropped records occur.

## Non-functional requirements

| Id | Requirement |
|---|---|
| N1 | THE SYSTEM SHALL depend on `zod` only at run time, and SHALL NOT import React, Next.js or any app folder (enforced by `pnpm check:boundaries`). |
| N2 | THE SYSTEM SHALL NOT use `eval`, `new Function`, `import()` of computed paths, or accept code strings; a unit test SHALL scan `packages/schema/src` for these. |
| N3 | Every `parse*` and `check*` function SHALL be total: it returns a result for any input and never throws (Requirement 2.4). |
| N4 | THE SYSTEM SHALL contain no application-domain words in identifiers, messages, fixtures or comments. |
| N5 | WHEN a config or deck fails validation THE SYSTEM SHALL report the error path in a form the app-definition hook can print (`a.b[2].c`). |

## Engine invariants touched by this spec

The property tests live in `packages/core` (see swiper-core Requirement 17). This spec provides the schema-side guarantees.

| Invariant (structure.md) | Schema guarantee | Requirement |
|---|---|---|
| 1. Every card has at least one valid action | `actions` default is all declared (2..4); a card subset is non-empty and declared | 3.1, 8.3, 9.2 |
| 2. Every declared action resolves to a valid transition | preference effects cover every action; classification cards carry a playable `expected` | 4.3, 9.3 |
| 5. Preference scores stay in range | card weights in [0,1], coefficients in [-1,1], `traits.prior` finite and >= 0 | 4.5, 8.2, 11.6, 11.7 |
| 8. Rule evaluation is total | rules are bounded plain data with safe paths | 5.1–5.5 |
| 9. Deck build is deterministic | canonical `stringifyDeck` and `stringifyCanonical` | 13.1–13.5 |
