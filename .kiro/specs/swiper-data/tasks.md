# Tasks: swiper-data

Owner of every task: `[Engine]`. Each numbered group is one reviewable PR into `main`. Builders tick boxes; only start once `requirements.md` says `Status: approved`.

Dependencies on the contract specs:

| Group | Needs merged | Can start early against |
|---|---|---|
| 1. Package, errors, readers | swiper-schema 1 (`JsonValue`, `Result` shape), 3 (`InputSchema`) | contract types only; `resolvePath` from a typed stub in `test/stubs/core.ts` |
| 2. Map and filter | swiper-schema 3 (`CardSchema`, `CatalogItemSchema`, value/trait sources); swiper-core 1 (`resolvePath`, `evaluateRule`) | a typed stub of the two core functions for unit tests |
| 3. Select, expected, assembly, report, properties | swiper-schema 3–4 (`parseDeck`, `stringifyDeck`, `stringifyCanonical`, `parseAppConfig` with `records-at-format` / `catalog-balance-by-expected`, `checkDeckAgainstConfig`), 5 (`arbAppConfig`, `arbRecordFor`); swiper-core 1 (`createRng`, `shuffle`) and 2 (`resolveExpected`) | none: property tests need the real primitives |
| 4. I/O build and CLI | group 3 | unit tests of `parseArgs` and exit codes can start after group 3 |

Decisions D1–D11 are resolved (design "Resolved decisions"): `tsx` runs the CLI (D1), `stringifyCanonical` and `arbRecordFor` come from swiper-schema (D2, D6). The Producer adds the root `tsconfig.json` reference to `packages/data` when group 1 lands.

- [x] 1. Package scaffold, error model and readers (PR 1)
  - [x] 1.1 `[Engine]` Create `packages/data/` with `package.json` (`@swiperkit/data`, dependencies `@swiperkit/schema` and `@swiperkit/core` only, `bin` → `bin/swiperkit-deck.ts`), `tsconfig.json` referencing schema and core, and `src/index.ts`. Ask the Producer to add the root `tsconfig.json` reference.
    - _Requirements: 1.1, N1_
  - [x] 1.2 `[Engine]` Add `src/errors.ts`: `DataError`, `DataErrorCode`, `DropReason`, `WarningCode` exactly as in design "Public API".
    - _Requirements: 19.1, 19.3_
  - [x] 1.3 `[Engine]` Add `src/io/paths.ts`: resolve input paths against the app folder, realpath containment (`input-outside-app`), configured-path messages.
    - _Requirements: 3.1, 3.2, 3.3, 19.3_
  - [x] 1.4 `[Engine]` Add `src/io/read-json.ts`: root array or `recordsAt` via `resolvePath`, `invalid-json`, `records-not-array`, 512 MiB limit, BOM strip.
    - _Requirements: 3.4, 3.5, 3.6, 4.1, 4.2, 4.3_
  - [x] 1.5 `[Engine]` Add `src/io/read-ndjson.ts`: streaming line reader, LF/CRLF, blank lines skipped, `malformed-line` drops with line numbers.
    - _Requirements: 3.5, 3.6, 5.1, 5.2, 5.3, 5.4_
  - [x] 1.6 `[Engine]` Add `src/io/read-csv.ts` and export `parseCsv`: RFC 4180 parser, dotted headers to nested objects, `csv-header-conflict`, empty cell omitted, number typing rule, `csv-parse-error` with line.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_
  - [x] 1.7 `[Engine]` Add `src/io/read.ts`: `readRecords(input, appDir)` dispatching by format, yielding `SourceRecord`s or an error, never throwing.
    - _Requirements: 3.6, 19.2_
  - [x] 1.8 `[Engine]` Unit tests: the reader rows of design "Testing strategy", including the CSV number typing table and an input symlinked outside the app folder.
    - _Requirements: 3.2, 4.3, 5.3, 6.1, 6.3, 6.5, 6.6_
  - [x] 1.9 `[Engine]` Static test over `packages/data/src`: no `eval(`, `new Function`, `Math.random`, `Date`, `setTimeout`, `fetch(`, no React/Next import, no deep `@swiperkit/*/src` import; no `node:` import under `src/pipeline/`.
    - _Requirements: 1.2, 1.4, N3_
  - [x] 1.10 `[Engine]` Checkpoint: `pnpm check` passes (includes the boundary check).
    - _Requirements: 1.2, 1.5_

- [x] 2. Stage 1: value sources, mapping, required fields and filter (PR 2)
  - [x] 2.1 `[Engine]` Add `src/pipeline/values.ts`: text conversion, `compileTemplate` (`invalid-template` at the template's config path) and `renderTemplate`, `const`, `meta` type keeping.
    - _Requirements: 2.3, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_
  - [x] 2.2 `[Engine]` Add trait resolution: `scale` with clamp, `const`, `round4` and `-0` normalisation, non-numeric omitted.
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x] 2.3 `[Engine]` Add `src/pipeline/map.ts` `mapCard`: every card field from the design table, tags rule with `tags-truncated`, image with `image-without-alt` and the `alt: { const: "" }` exception, `CardSchema` validation (`invalid-card` with first issue path), no rewriting.
    - _Requirements: 9.2, 9.3, 9.4, 11.1, 11.2, 11.3, 11.4_
  - [x] 2.4 `[Engine]` Add `mapCatalogItem`: catalog fields, `no-traits` before `CatalogItemSchema`.
    - _Requirements: 15.1, 15.2_
  - [x] 2.5 `[Engine]` Add `src/pipeline/collect.ts` steps 1–3: `not-an-object`, filter via `evaluateRule` on the raw record, mapping drops; counters and 5 samples per reason.
    - _Requirements: 9.1, 9.5, 9.6, 10.1, 10.2, 10.3, 10.4_
  - [x] 2.6 `[Engine]` Unit tests: values rows and drop rows of design "Testing strategy"; a record with two problems records only the first reason.
    - _Requirements: 7.2, 7.4, 8.1, 9.2, 9.5, 11.3_
  - [x] 2.7 `[Engine]` Checkpoint: `pnpm check` passes.

- [x] 3. Stage 2: expected answers, dedupe, sampling, catalog, assembly and report (PR 3)
  - [x] 3.1 `[Engine]` Collector step 4: `resolveExpected` for `expected.rules` with per-rule hit counts (`no-rule-matched`), `from: "card"` checks (`missing-expected`, `unknown-expected`); preference sets no `expected`.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_
  - [x] 3.2 `[Engine]` Collector step 5: `duplicate-id`, `dedupeBy` over the mapped card with canonical-JSON equality, missing value never dedupes, first kept wins.
    - _Requirements: 13.1, 13.2, 13.3, 13.4_
  - [x] 3.3 `[Engine]` Add `src/pipeline/select.ts`: unbalanced seeded sample and the balanced round-robin over key-sorted groups with one `createRng(seed)`; output in record order; `shortfall`.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_
  - [x] 3.4 `[Engine]` Catalog section: own input, `catalog.select` defaults (size 1000, deck seed); a test that catalog `balanceBy: "expected"` and `recordsAt` with a non-JSON format come back as `invalid-config` with `details.code` `catalog-balance-by-expected` / `records-at-format` from `parseAppConfig`, before any input is read.
    - _Requirements: 2.4, 4.4, 15.1, 15.3, 15.4_
  - [x] 3.5 `[Engine]` Use `stringifyCanonical` from `@swiperkit/schema` (schema task 3.5, D2) for `deck.report.json` and for `dedupeBy` equality keys; no local canonicaliser. Static test: no `JSON.stringify(` under `src/pipeline/`.
    - _Requirements: 1.3, 13.2, 17.1, 16.3_
  - [x] 3.6 `[Engine]` Add `src/pipeline/build.ts` `buildFromRecords`: `parseAppConfig` (`invalid-config` with formatted paths and `details.code`), template precompile, both sections, assembly, `parseDeck` + `checkDeckAgainstConfig` (`invalid-deck`), `stringifyDeck` of the parsed deck.
    - _Requirements: 2.1, 2.2, 16.1, 16.2, 16.4, 19.1, 19.2_
  - [x] 3.7 `[Engine]` Add `src/pipeline/report.ts`: `BuildReport` per design, expected section, the five warnings, canonical serialisation.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5_
  - [x] 3.8 `[Engine]` Golden test: `test/fixtures/alpha/` (domain-free classification config + 40 JSONL records) builds to the committed `expected.deck.json` and `expected.report.json` byte for byte; a preference fixture with a CSV catalog does the same.
    - _Requirements: 16.3, 17.2, 15.1_
  - [x] 3.9 `[Engine]` Property test `deck build is deterministic`, including a config with shuffled object key order.
    - _Requirements: 20.1, 16.3, N4_
  - [x] 3.10 `[Engine]` Property test `balanced selection differs by at most one per group`.
    - _Requirements: 20.2, 14.4_
  - [x] 3.11 `[Engine]` Property test `cards no rule decides are dropped`.
    - _Requirements: 20.5, 12.1, 12.2_
  - [x] 3.12 `[Engine]` Property test `no record invents fields` (records from `arbRecordFor(config)`; moved from group 2 because it needs schema group 5).
    - _Requirements: 20.3, 11.1, 11.4_
  - [x] 3.13 `[Engine]` Property test `filter is total and every record is accounted for` (real core `evaluateRule`; `arbRecordFor` records mixed with `fc.anything()`).
    - _Requirements: 20.4, 10.4, 1.3_
  - [x] 3.14 `[Engine]` Checkpoint: `pnpm check` passes.

- [x] 4. File build, `deck:build` CLI and performance (PR 4)
  - [x] 4.1 `[Engine]` Add `src/build-deck.ts` `buildDeck({ config, appDir })`: streams both inputs through the collectors, returns `BuildResult`, never throws.
    - _Requirements: 3.1, 5.4, 19.2, N2_
  - [x] 4.2 `[Engine]` Add `src/cli.ts` `parseArgs` and `runCli`: options and defaults, path containment (`usage`), config discovery (`config-not-found`), one dynamic `import()` with `default ?? config` (`config-load-failed`), summary/warning/error line formats, `--quiet`.
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.8, 1.4_
  - [x] 4.3 `[Engine]` Add `src/io/write.ts`: both temp files written before either rename; on failure nothing renamed (`write-failed`); `--check` byte compare.
    - _Requirements: 18.5, 18.6_
  - [x] 4.4 `[Engine]` Add `bin/swiperkit-deck.ts` (D1: run with `tsx`, extensionless imports) and document the `deck:build` / `deck:check` scripts of design "CLI contract" for the App Builder (`templates/next-app/`). Verify in a scratch app folder that `pnpm --filter <app> deck:build` finds `tsx` from the root `node_modules/.bin` and loads a `swiper.config.ts` that imports `deck.config.ts` and `@swiperkit/schema`; if `tsx` is not on the script `PATH`, report to the Producer (fallback: `tsx` as a devDependency of the template).
    - _Requirements: 18.1, 18.3_
  - [x] 4.5 `[Engine]` CLI tests through `runCli` in a temp app folder: exit 0, 1, 2, 3; existing files untouched on error; output is identical when run from a different working directory with `--cwd`.
    - _Requirements: 18.5, 18.6, 18.7, 16.3_
  - [x] 4.6 `[Engine]` Benchmark-style test: a generated 100 000-line NDJSON input builds in under 30 s.
    - _Requirements: N2_
  - [x] 4.7 `[Engine]` Checkpoint: `pnpm check` passes.

- [x] 5. Generic trait sources in the map stage (amendment 2026-11-03, ADR 0002 stage 1). Depends on: swiper-schema group 6.
  - [x] 5.1 `[Engine]` Replace the scale branch in `src/pipeline/values.ts` with `resolveTrait(source, record)` per design: `const`, single field, `difference`, `mean` (sum in declared order), `from > to`, finite checks on every field and on `v`, `round4`, `-0`. Used by the deck map and `mapCatalogItem`. No new dependencies; no thrown error.
    - _Requirements: 8.1, 8.5, 8.6, 8.7, 8.8, 15.1_
  - [x] 5.2 `[Engine]` Unit tests for `resolveTrait`: forward scale unchanged (both clamps, midpoint, `round4` of 1/3); reversed scale (`[50, 0]` at 0, 25, 50, below, above); `difference` including negative result and clamp; `mean` of 2 and 8 fields; omitted when one field is missing, a numeric string, `null`, an array, `NaN`, or `Infinity`; overflow (`Number.MAX_VALUE` twice in `mean`, `MAX_VALUE` minus `-MAX_VALUE` in `difference`) omitted not thrown; card kept and no drop counted; catalog item uses the same function (an item whose only trait is omitted drops with `no-traits`).
    - _Requirements: 8.1, 8.2, 8.5, 8.6, 8.7, 15.2_
  - [x] 5.3 `[Engine]` fast-check properties over `buildFromRecords` and `resolveTrait` (records from `arbRecordFor(arbAppConfig())` mixed with `fc.anything()`, runs as in Requirement 20): `trait weight is in range or omitted, never throws`; `reversed scale is the complement` (before rounding exact, after rounding within 0.0001, omitted together); `trait evaluation is deterministic`; extend `deck build is deterministic` (3.9) to configs with the new forms and shuffled key order.
    - _Requirements: 20.1, 20.6, 20.7, 20.8, 8.8_
  - [x] 5.4 `[Engine]` Regression: rebuild the FoodSense and TravelTaste decks with `deck:check` (and the committed `expected.deck.json` / `expected.report.json` goldens of tasks 3.8) and confirm they are byte for byte unchanged. Add a golden fixture using all four forms (domain-free) with committed expected output.
    - _Requirements: 8.1, 16.3, 16.1_
  - [x] 5.5 `[Engine]` Checkpoint: `pnpm check` passes.
