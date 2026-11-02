# Tasks: swiper-schema

Owner of every task: `[Engine]`. Each numbered group is one reviewable PR into `main`. Builders tick boxes; only start once `requirements.md` says `Status: approved`.

Dependency order: 1 → 2 → 3 → 4 → 5. Each group adds its own files under `packages/schema/src/` and only imports from earlier groups. swiper-core group 1 can start as soon as group 2 is merged (see swiper-core tasks).

Amendment 2026-11-02 (requirements.md note, design "Amendment 2026-11-02"): new tasks 3.5–3.7 and 5.6–5.7 only; groups 1–2 are unchanged. swiper-data group 3 needs schema group 3 (`stringifyCanonical`) and group 5 (`arbRecordFor`).

- [x] 1. Primitives, versioning and the parse API (PR 1). Depends on: nothing.
  - [x] 1.1 `[Engine]` Add `src/version.ts`: keep `SCHEMA_VERSION = "0.1.0"`, add `SchemaVersionSchema` and `isCompatibleVersion` with the table in design "Versioning".
    - _Requirements: 1.1, 1.3, 1.4_
  - [x] 1.2 `[Engine]` Add `src/primitives.ts`: `JsonPrimitiveSchema`, recursive `JsonValueSchema`, `FieldPathSchema` (rejects `__proto__`, `prototype`, `constructor`), id and function-name schemas.
    - _Requirements: 5.4, 12.1, 14.1_
  - [x] 1.3 `[Engine]` Add `src/api.ts` scaffolding: `Issue`, `ParseResult`, `formatPath`, and a `toIssues` mapper from Zod issues to `{ code, path, message }` with `try/catch` for unparseable input.
    - _Requirements: 2.1, 2.3, 2.4, N5_
  - [x] 1.4 `[Engine]` Unit tests: version accept/reject table, field path accept/reject list, `formatPath`.
    - _Requirements: 1.3, 1.4, 5.4_
  - [x] 1.5 `[Engine]` Static test: `src/` contains no `eval(`, `new Function` or `Function(`.
    - _Requirements: N2_
  - [x] 1.6 `[Engine]` Checkpoint: `pnpm check` passes (includes the boundary check).
    - _Requirements: N1_

- [x] 2. Rule language, actions and effects (PR 2). Depends on: group 1.
  - [x] 2.1 `[Engine]` Add `src/rule.ts`: `ConditionSchema` (seven strict variants), recursive `RuleSchema` with `MAX_RULE_DEPTH = 8` and 32-child limit (`rule-too-complex`).
    - _Requirements: 5.1, 5.2, 5.3, 5.5_
  - [x] 2.2 `[Engine]` If `Rule` cannot be inferred, add the hand-written type and a type-level equality test.
    - _Requirements: 14.1_
  - [x] 2.3 `[Engine]` Add `src/action.ts`: `DirectionSchema`, `ActionSchema`, `RESERVED_KEYS`.
    - _Requirements: 3.2, 3.4, 3.5_
  - [x] 2.4 `[Engine]` Add `src/effect.ts`: `EffectSchema` (seven single-key strict variants, `traits` in [-1, 1]), `EFFECT_PRIMITIVES`.
    - _Requirements: 4.4, 4.5, 4.6, 12.3_
  - [x] 2.5 `[Engine]` Unit tests: one valid and one invalid case per operator and per effect primitive, each asserting the issue path.
    - _Requirements: 4.4, 4.6, 5.1, 5.2_
  - [x] 2.6 `[Engine]` Start `src/testing.ts` with `arbRule({ maxDepth })` and `arbRecord()`, and add the `./testing` subpath to `packages/schema/package.json` `exports`, so swiper-core group 1 can property-test the evaluator before groups 3–5 land.
    - _Requirements: 5.1, 5.2, 5.3 (supports swiper-core 17.8)_
  - [x] 2.7 `[Engine]` Checkpoint: `pnpm check` passes.

- [x] 3. Deck config, cards and deck.json (PR 3). Depends on: groups 1–2.
  - [x] 3.1 `[Engine]` Add `src/deck-config.ts`: `ValueSourceSchema`, `TraitSourceSchema`, `InputSchema`, `CardMapSchema`, `CatalogMapSchema`, `SelectSchema`, `DeckConfigSchema`.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.6, 7.8, 7.9_
  - [x] 3.2 `[Engine]` Add `src/card.ts`: `CardSchema` (defaults for `tags`, `traits`, `meta`), `CatalogItemSchema`, `DeckSchema` with unique-id refinements for cards and catalog.
    - _Requirements: 1.2, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_
  - [x] 3.3 `[Engine]` Add `parseDeckConfig`, `parseDeck`, `stringifyDeck` (sorted keys, 2-space indent, trailing newline).
    - _Requirements: 2.1, 2.2, 13.1_
  - [x] 3.4 `[Engine]` Unit tests: empty deck parses; duplicate card id fails at the second index; trait weight 1.01 fails; `actions: []` fails; `map.image` accepts both a field path and `{ src, alt }`; a card `image` without `alt` fails.
    - _Requirements: 7.9, 8.2, 8.3, 8.4, 8.5, 8.7_
  - [x] 3.5 `[Engine]` Add `src/canonical.ts` with `stringifyCanonical(value)` (recursive code-point key sort, arrays in order, 2-space indent, trailing newline); define `stringifyDeck` as `stringifyCanonical` of the deck; export both from `src/index.ts`. (Amendment D2.)
    - _Requirements: 13.1, 13.4_
  - [x] 3.6 `[Engine]` Add `deckConfigChecks` as a `superRefine` on `DeckConfigSchema`: `records-at-format` for `input.recordsAt` and `catalog.input.recordsAt` with a non-`json` format, `catalog-balance-by-expected` for `catalog.select.balanceBy: "expected"`. (Amendment D4.)
    - _Requirements: 7.10, 7.11_
  - [x] 3.7 `[Engine]` Unit tests: `stringifyCanonical` sorts nested keys, keeps array order, ends with one newline and equals `stringifyDeck` on a deck; `recordsAt` with `jsonl` and with `csv` fails at the `recordsAt` path, with `json` passes; catalog `balanceBy: "expected"` fails at `["catalog", "select", "balanceBy"]`; the same configs nested in an app config report under `["deck", …]`; a catalog with its own `input` and no `select` parses.
    - _Requirements: 7.8, 7.10, 7.11, 13.4_
  - [x] 3.8 `[Engine]` Checkpoint: `pnpm check` passes.

- [x] 4. App config, compatibility and function refs (PR 4). Depends on: groups 1–3.
  - [x] 4.1 `[Engine]` Add `src/app-config.ts`: `TraitDefSchema`, `TraitsSchema` (`{ prior, items }`, prior default 1), `ExpectedSchema`, `FeedbackSchema`, `OrderSchema`, `ResultStrategySchema`, `ThemeRefSchema`, the two mode schemas and `AppConfigSchema` discriminated on `mode`.
    - _Requirements: 1.2, 3.1, 4.1, 4.2, 4.3, 6.1, 6.4, 10.1, 10.2, 10.6, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_
  - [x] 4.2 `[Engine]` Implement `crossFieldChecks` with every code in the design table, and `applyModeDefaults` for `feedback.timing`.
    - _Requirements: 3.3, 3.4, 4.3, 4.5, 6.2, 6.3, 7.5, 7.7, 10.2, 10.3, 10.4, 10.5, 11.1, 11.2, 11.5_
  - [x] 4.3 `[Engine]` Add `parseAppConfig`, `checkDeckAgainstConfig`, `collectFunctionRefs`, `defineAppConfig`, `defineDeckConfig`.
    - _Requirements: 2.1, 2.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 12.2, 14.2, 14.3_
  - [x] 4.4 `[Engine]` Invalid fixtures in `test/fixtures/invalid/`, one per cross-field code, each asserting exactly that code and path.
    - _Requirements: 2.3, 9.2, 9.3, 9.4, 9.5, 9.6, 10.3, 10.4, 10.5_
  - [x] 4.5 `[Engine]` Valid fixtures: a generic classification config with expected rules over `meta.<key>` and `pause` feedback (the quiz shape), a generic preference config with trait-profile and recommend, and matching decks. Domain-free names only (`alpha`, `beta`, …).
    - _Requirements: 2.2, 4.1, 4.5, N4_
  - [x] 4.6 `[Engine]` Unit tests for `traits.prior`: omitted parses to `1`; `0` and `2.5` are accepted unchanged; `-0.1`, `NaN`, `Infinity`, `-Infinity` and `"1"` each fail with one issue at `["traits", "prior"]`; a classification config without `traits` still parses.
    - _Requirements: 11.6, 11.7, 2.3_
  - [x] 4.7 `[Engine]` Checkpoint: `pnpm check` passes.

- [x] 5. Session snapshot, arbitraries and schema property tests (PR 5). Depends on: groups 1–4.
  - [x] 5.1 `[Engine]` Add `src/session.ts`: `OutcomeSchema`, `SessionStateSchema`, `SessionSnapshotSchema`, `parseSessionSnapshot`.
    - _Requirements: 1.2, 15.1, 15.2, 2.1_
  - [x] 5.2 `[Engine]` Extend `src/testing.ts` with `arbAppConfig` (draws `traits.prior` from omitted, `0` and finite values in `(0, 10]`; preference effects draw coefficients so each list sums inside `[-1, 1]`), `arbDeckFor` (catalog items included when `recommend` is configured) and `arbActionSequence`.
    - _Requirements: 14.1 (supports swiper-core 17)_
  - [x] 5.3 `[Engine]` Property test `generated configs always parse`: every `arbAppConfig()` value and every `arbDeckFor` deck parse, and `checkDeckAgainstConfig` returns `[]`.
    - _Requirements: 2.2, 9.1_
  - [x] 5.4 `[Engine]` Property test `parse never throws`: every `parse*` returns a result for `fc.anything()`.
    - _Requirements: 2.4, N3_
  - [x] 5.5 `[Engine]` Property test `deck stringify is canonical`: deep-equal decks give identical strings, and `parseDeck(JSON.parse(stringifyDeck(d)))` deep-equals `d`; for any `JsonValue` (fast-check `fc.jsonValue()` and key-shuffled copies), `stringifyCanonical` gives identical strings and `JSON.parse` round-trips.
    - _Requirements: 13.2, 13.3, 13.5 (supports invariant 9)_
  - [x] 5.6 `[Engine]` Extend `src/testing.ts` with `arbRecordFor(config, { section? })`: collect the raw-record paths the section reads (map value sources and template placeholders, trait sources, `source.idField`, `source.url`, `select.filter` conditions), then build `fc.record` objects with each path optional and values drawn from blank and non-empty strings, finite numbers, booleans, `null` and string arrays. (Amendment D6.)
    - _Requirements: 16.1, 16.2 (supports swiper-data 20)_
  - [x] 5.7 `[Engine]` Property test `config-aware records cover the read paths`: every `arbRecordFor(arbAppConfig())` value is a plain JSON object; with a fixed seed over 200 runs, each read path is present at least once and absent at least once.
    - _Requirements: 16.1, 16.2_
  - [x] 5.8 `[Engine]` Checkpoint: `pnpm check` passes.

- [ ] 6. Generic trait sources (amendment 2026-11-03, ADR 0002 stage 1). Depends on: groups 3 and 5.
  - [ ] 6.1 `[Engine]` Change `TraitSourceSchema` in `src/deck-config.ts` to the four forms of design "Deck config": shared `ScaleSchema` (finite bounds, `from !== to`), `fields` + `combine` for `difference` (exactly 2) and `mean` (2 to 8). Update the exported inferred type; keep the `field`-only and `const` branches parsing as before.
    - _Requirements: 7.4, 7.12, 7.14, 7.16, 7.17_
  - [ ] 6.2 `[Engine]` Unit tests, one per form and per error, each asserting exactly one issue with the code and path: valid `[0, 50]`; valid reversed `[50, 0]`; valid negative bounds; `bad-scale` for `[5, 5]`, `NaN`, `Infinity`, length 1 and 3; difference with 2 fields valid, with 1 and 3 `bad-fields-count`; mean with 2 and 8 valid, with 1 and 9 `bad-fields-count`; `unknown-combine` for `"sum"`; mixed forms (`field` with `fields`, `combine` without `fields`, `const` with `scale`, missing `scale`, unknown key) rejected at the trait source path; bad field path inside `fields` (`__proto__`) reported at `["…", "fields", 1]`. Same cases once under `catalog.map.traits`, and once through `parseAppConfig` with the `["deck", …]` prefix. Existing fixtures still parse unchanged.
    - _Requirements: 7.12, 7.13, 7.14, 7.15, 7.16, 7.17_
  - [ ] 6.3 `[Engine]` Valid fixture: extend the generic preference config in `test/fixtures/valid/` with one trait per new form (domain-free names `alpha`, `beta`), plus a deck built from it that `parseDeck` accepts (card shape unchanged). Update the zod-to-docs table or JSON schema export, if present, and `pnpm check:boundaries` stays green.
    - _Requirements: 7.17, N4_
  - [ ] 6.4 `[Engine]` Extend `arbAppConfig` to draw all four trait forms (including `from > to` and 2 to 8 fields), and `arbRecordFor` to treat every path in `fields` as a read path (present and absent at least once over 200 runs, values drawn so some are non-numeric). Re-run property tests 5.3 and 5.7.
    - _Requirements: 16.1, 16.2, 7.12, 7.14_
  - [ ] 6.5 `[Engine]` Checkpoint: `pnpm check` passes.
