Status: approved

# Requirements: swiper-data

## Introduction

`@swiperkit/data` is the Node-only deck build: stages 1 (map) and 2 (select) of ADR 0002. It reads an app's raw dataset (JSON, NDJSON, CSV), filters raw records with the rule language, maps them to canonical cards, resolves classification answers from expected rules at build time, dedupes, balances and samples with a seed, builds the recommendation catalog, and writes a byte-identical `deck.json` plus a `deck.report.json`. Apps run it as `pnpm deck:build`. It reuses the rule evaluator, path resolver and seeded random source from `@swiperkit/core` and all types and validators from `@swiperkit/schema`. Sources of truth: `docs/decisions/0002-from-dataset-to-game.md`, the `swiper-schema` spec (config and deck types, `stringifyDeck`, `stringifyCanonical`, `arbRecordFor`; amendment 2026-11-02) and the `swiper-core` spec (`resolvePath`, `evaluateRule`, `resolveExpected`, `createRng`, `shuffle`).

Glossary:

| Term | Meaning |
|---|---|
| Raw record | One object read from the input file, before mapping |
| Candidate | A mapped, valid card that passed the filter, expected resolution and dedupe |
| Drop | A record removed for a reason other than the filter; always counted by reason in the report |
| Filtered out | A record for which `select.filter` returned false; counted, not a drop |
| Build | One run of the pipeline for one app config, producing `deck.json` and `deck.report.json` |
| App folder | The directory holding `swiper.config.ts`; every input path is relative to it |

## Requirements

### Requirement 1: Package boundaries

**User Story:** As the crew, I want the deck build isolated in a Node-only package that depends only on the contract packages, so that build code never reaches the browser and the core stays framework-free.

#### Acceptance Criteria

1. THE SYSTEM SHALL be published as the workspace package `@swiperkit/data` with runtime dependencies `@swiperkit/schema` and `@swiperkit/core` only.
2. THE SYSTEM SHALL NOT import React, Next.js, any app folder or any `@swiperkit/*` path other than a package's public entry (enforced by `pnpm check:boundaries` and a unit test over `src/`).
3. THE SYSTEM SHALL evaluate rules only through `evaluateRule` from `@swiperkit/core`, resolve field paths only through `resolvePath`, resolve expected answers only through `resolveExpected`, draw randomness only from `createRng` and `shuffle`, and serialise JSON only through `stringifyDeck` and `stringifyCanonical` from `@swiperkit/schema`.
4. THE SYSTEM SHALL NOT use `eval`, `new Function`, `Math.random`, `Date`, timers or network access in `src/`, except the CLI's single dynamic import of the app config file (Requirement 18.3).
5. THE SYSTEM SHALL contain no application-domain words in identifiers, messages, fixtures or comments.

### Requirement 2: Config loading and validation

**User Story:** As a curator, I want the build to validate the whole app config before reading any data, so that a typo fails fast with a path instead of producing a wrong deck.

#### Acceptance Criteria

1. WHEN a build starts THE SYSTEM SHALL validate the composed app config with `parseAppConfig` and use `config.deck` as the deck config.
2. IF `parseAppConfig` returns issues THEN THE SYSTEM SHALL fail the build with error `invalid-config`, report every issue with its path formatted by `formatPath` and its schema code in `details.code`, and write no file.
3. IF a template value source contains a placeholder that is not a valid field path, or an unbalanced `{` or `}` that is not part of an escape `{{` / `}}`, THEN THE SYSTEM SHALL fail the build with error `invalid-template` at the template's config path before reading any input.
4. IF `deck.catalog.select.balanceBy` is `"expected"` THEN THE SYSTEM SHALL fail the build with error `invalid-config` at `["deck", "catalog", "select", "balanceBy"]` with `details.code` `catalog-balance-by-expected`, as reported by `parseAppConfig` (swiper-schema 7.11), before reading any input.

### Requirement 3: Input files

**User Story:** As a curator, I want inputs addressed relative to the app folder and kept inside it, so that a build is reproducible from a clean clone and cannot read arbitrary files.

#### Acceptance Criteria

1. THE SYSTEM SHALL resolve `input.path` (and `catalog.input.path`) relative to the app folder.
2. IF the resolved real path (after following symlinks) is outside the app folder THEN THE SYSTEM SHALL fail with error `input-outside-app`.
3. IF the input file does not exist or cannot be read THEN THE SYSTEM SHALL fail with error `input-not-found` naming the configured path, not the absolute path.
4. IF a `json` or `csv` input is larger than 512 MiB THEN THE SYSTEM SHALL fail with error `input-too-large`; `jsonl` inputs SHALL be streamed and have no size limit.
5. THE SYSTEM SHALL decode every input as UTF-8 and strip one leading byte-order mark.
6. THE SYSTEM SHALL yield records in file order with a zero-based record index, plus the one-based line number for `jsonl`.

### Requirement 4: JSON reader

**User Story:** As a curator, I want to read a JSON export whose records sit at the root or under a key, so that common dataset dumps work without preprocessing.

#### Acceptance Criteria

1. WHEN `format` is `json` and `recordsAt` is absent THE SYSTEM SHALL require the root value to be an array and use its elements as records.
2. WHEN `recordsAt` is set THE SYSTEM SHALL resolve it with `resolvePath` on the root value and require the result to be an array.
3. IF the file is not valid JSON THEN THE SYSTEM SHALL fail with error `invalid-json`, and IF the record container is not an array THEN THE SYSTEM SHALL fail with error `records-not-array`.
4. IF `recordsAt` is set and `format` is not `json` THEN THE SYSTEM SHALL fail with error `invalid-config` at that input's `recordsAt` path (`["deck", "input", "recordsAt"]` or `["deck", "catalog", "input", "recordsAt"]`) with `details.code` `records-at-format`, as reported by `parseAppConfig` (swiper-schema 7.10), before reading any input.

### Requirement 5: NDJSON reader

**User Story:** As a curator, I want to stream newline-delimited JSON, so that large dataset dumps can be filtered without loading them into memory.

#### Acceptance Criteria

1. WHEN `format` is `jsonl` THE SYSTEM SHALL treat the file as NDJSON: one JSON value per line, LF or CRLF line endings.
2. THE SYSTEM SHALL skip lines that are empty or contain only whitespace, without counting them as records.
3. IF a non-empty line is not valid JSON THEN THE SYSTEM SHALL drop it with reason `malformed-line` and continue.
4. THE SYSTEM SHALL read the file as a stream so that memory use does not grow with the number of lines.

### Requirement 6: CSV reader

**User Story:** As a curator, I want to read a CSV export with typed numbers and nested headers, so that `scale`, numeric rules and dotted paths work on spreadsheet data.

#### Acceptance Criteria

1. WHEN `format` is `csv` THE SYSTEM SHALL parse RFC 4180 CSV: comma delimiter, fields optionally enclosed in double quotes, `""` as an escaped quote inside a quoted field, quoted fields spanning line breaks, LF or CRLF record endings.
2. THE SYSTEM SHALL use the first record as the header row and map each later record to an object keyed by header.
3. WHEN a header contains dots THE SYSTEM SHALL build nested objects from its segments (`a.b` sets `{ a: { b: value } }`), and IF two headers conflict (`a` and `a.b`, or a duplicate header) THEN THE SYSTEM SHALL fail with error `csv-header-conflict`.
4. WHEN a cell is empty THE SYSTEM SHALL omit the key from the record, so the field is missing.
5. WHEN a cell matches `^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$`, `Number(cell)` is finite, and a cell without `.` or exponent is a safe integer, THE SYSTEM SHALL store it as a number; otherwise THE SYSTEM SHALL store it as a string (so leading-zero codes and integers above 2^53 stay exact).
6. IF a record has more cells than headers, or a quoted field is not closed at end of file, THEN THE SYSTEM SHALL fail with error `csv-parse-error` naming the line; a record with fewer cells SHALL treat the missing cells as empty.

### Requirement 7: Value sources

**User Story:** As a curator, I want each card field filled from a field path, a template or a constant, so that I can shape cards from any record layout.

#### Acceptance Criteria

1. WHEN a value source is a field path THE SYSTEM SHALL read it with `resolvePath` on the raw record.
2. WHEN a value source is `{ template }` THE SYSTEM SHALL replace each `{path}` placeholder with the string form of the value at that path, treat `{{` and `}}` as literal braces, and IF any placeholder's value is missing THEN THE SYSTEM SHALL treat the whole value as missing.
3. WHEN a value source is `{ const }` THE SYSTEM SHALL use the constant, with `null` meaning missing.
4. THE SYSTEM SHALL convert a resolved value to text only when it is a string or a finite number (`String(n)`); booleans, `null`, arrays and objects SHALL be missing for text fields.
5. THE SYSTEM SHALL trim text values and treat an empty result as missing.
6. WHEN a `meta` value source resolves THE SYSTEM SHALL keep its JSON primitive type (string, finite number or boolean) after trimming strings, and SHALL omit the key when the value is missing, `null` or not a primitive.

### Requirement 8: Trait weights

**User Story:** As a curator, I want numeric dataset fields normalised into trait weights, so that cards carry comparable 0..1 weights.

#### Acceptance Criteria

1. WHEN a trait source is `{ field, scale: [from, to] }` and the value is a finite number THE SYSTEM SHALL set `w = clamp01((v - from) / (to - from))`; `from > to` is valid and yields a weight that falls as `v` rises, and for `from < to` the result is exactly what it was before the amendment.
2. WHEN the value is missing or not a finite number THE SYSTEM SHALL omit the trait from the card and SHALL NOT drop the card.
3. WHEN a trait source is `{ const }` THE SYSTEM SHALL use the constant.
4. THE SYSTEM SHALL round every weight to 4 decimal places (`Math.round(w × 10000) / 10000`) and normalise `-0` to `0`.
5. WHEN a trait source is `{ fields: [a, b], combine: "difference", scale }` and both fields are finite numbers on the record THE SYSTEM SHALL take `v = a - b` and scale it as in 8.1.
6. WHEN a trait source is `{ fields, combine: "mean", scale }` (2 to 8 fields) and every field is a finite number on the record THE SYSTEM SHALL take `v` as the sum of the values in declared order divided by the field count, and scale it as in 8.1.
7. IF any field of a combined source is missing, not a number, or not finite, or `v` itself is not finite (overflow), THEN THE SYSTEM SHALL omit the trait from that card, exactly as for a missing single field (8.2), and SHALL NOT drop the card, count a drop, or throw. A field present as a numeric string is not a finite number (as in 8.2).
8. THE SYSTEM SHALL evaluate every trait form with the same function for deck and catalog maps, SHALL keep every emitted weight in `[0, 1]` (supports swiper-core invariant 5), and SHALL read no value other than the named fields (supports invariant 9: same config and records give the same bytes; no clock, no randomness, no iteration over object keys).

### Requirement 9: Required fields and drop reasons

**User Story:** As a curator, I want records that lack required data dropped and counted by reason, so that no card is guessed and I can see what to fix.

#### Acceptance Criteria

1. IF a record is not a plain object THEN THE SYSTEM SHALL drop it with reason `not-an-object`.
2. IF `map.id` is missing THEN THE SYSTEM SHALL drop the record with reason `missing-id`; IF `map.title` is missing THEN reason `missing-title`; IF `map.source.idField` is missing THEN reason `missing-source-id`.
3. WHEN an optional field (`description`, `explanation`, `glyph`, `category`, `tags`, a `meta` key, a trait) is missing THE SYSTEM SHALL omit it from the card and keep the card.
4. WHEN `map.image.src` resolves but `map.image.alt` is missing THE SYSTEM SHALL omit the image and count warning `image-without-alt`; it SHALL NOT invent alt text. WHEN `map.image.alt` is `{ const: "" }` THE SYSTEM SHALL keep `alt: ""` (decorative), as the one exception to Requirement 7.5.
5. THE SYSTEM SHALL check reasons in the order of this requirement and record exactly one drop reason per dropped record.
6. THE SYSTEM SHALL count every drop under its reason and keep up to 5 samples per reason (record index, line when known, source id when known, issue path when known).

### Requirement 10: Filter on raw records

**User Story:** As a curator, I want to filter the raw dataset with the rule language, so that I can exclude records by fields the card never shows.

#### Acceptance Criteria

1. WHEN `select.filter` is set THE SYSTEM SHALL evaluate it with `evaluateRule` over the raw record before mapping.
2. WHEN the filter returns false THE SYSTEM SHALL count the record as filtered out and not map it.
3. WHEN `select.filter` is absent THE SYSTEM SHALL pass every record.
4. THE SYSTEM SHALL account for every record read: `read = filteredOut + dropped + candidates` for the deck and for the catalog.

### Requirement 11: Map to cards

**User Story:** As the engine and UI, I want every card produced by the build to be a valid canonical card that comes only from its record, so that what plays is exactly what the data says.

#### Acceptance Criteria

1. THE SYSTEM SHALL build each card from `map`: `id`, `title`, `description`, `explanation`, `image: { src, alt }`, `glyph`, `category`, `tags`, `traits`, `meta`, `expected` (only for `expected: { from: "card" }`) and `source: { dataset, id, url? }`, and SHALL set no other field.
2. WHEN `map.tags` resolves to an array THE SYSTEM SHALL keep its string and finite-number elements as trimmed non-empty strings in order without duplicates, and WHEN it resolves to a single string THE SYSTEM SHALL use `[string]`; THE SYSTEM SHALL keep at most 32 tags and count warning `tags-truncated` when it cuts.
3. THE SYSTEM SHALL validate each mapped card with `CardSchema` and IF it fails THEN drop it with reason `invalid-card` and keep the first issue path in the sample.
4. THE SYSTEM SHALL NOT truncate, sanitise or rewrite any text value or id to make it pass validation.

### Requirement 12: Expected answers at build time

**User Story:** As an author of a classification app over unlabelled data, I want the build to decide each card's answer from my rules and drop cards no rule decides, so that no card is ever shown with a guessed answer.

#### Acceptance Criteria

1. WHEN mode is `classification` THE SYSTEM SHALL set `card.expected = resolveExpected(config.expected, card)` on the mapped card.
2. WHEN `resolveExpected` returns `null` under `expected.rules` THE SYSTEM SHALL drop the card with reason `no-rule-matched`.
3. WHEN `expected` is `{ from: "card" }` and the mapped value is missing THE SYSTEM SHALL drop the card with reason `missing-expected`, and WHEN the value is not a declared action id THE SYSTEM SHALL drop it with reason `unknown-expected`.
4. THE SYSTEM SHALL report for every expected rule its index, action and the number of mapped cards it decided (first match wins), plus the number of cards no rule decided.
5. WHEN mode is `preference` THE SYSTEM SHALL NOT set `expected` on any card.

### Requirement 13: Duplicate ids and dedupe

**User Story:** As a curator, I want duplicate records removed predictably, so that the same item never appears twice in a deck.

#### Acceptance Criteria

1. IF a valid card has the same `id` as an earlier kept card THEN THE SYSTEM SHALL drop it with reason `duplicate-id`.
2. WHEN `select.dedupeBy` is set THE SYSTEM SHALL read it with `resolvePath` on the mapped card and drop any later card whose value equals an earlier kept card's value, with reason `duplicate`; values are equal when their `stringifyCanonical` strings are equal.
3. WHEN the `dedupeBy` value is missing THE SYSTEM SHALL keep the card.
4. THE SYSTEM SHALL keep the first card in record order in every duplicate group.

### Requirement 14: Balance and seeded sampling

**User Story:** As a curator, I want a fixed-size deck sampled with a seed and balanced across answers or categories, so that the deck is reproducible and no answer dominates.

#### Acceptance Criteria

1. WHEN `balanceBy` is absent and there are more candidates than `size` THE SYSTEM SHALL select the first `size` candidates of `shuffle(candidates, createRng(seed))`.
2. WHEN `balanceBy` is `"expected"` THE SYSTEM SHALL group candidates by `card.expected`; WHEN it is a field path THE SYSTEM SHALL group by the string form of the value at that path on the mapped card (first element for arrays, `""` when missing).
3. WHEN `balanceBy` is set THE SYSTEM SHALL order groups by key (code-point order), shuffle each group in that order with one `createRng(seed)`, then take cards round-robin over the groups (round `r` takes the `r`-th card of each group that still has one) until `size` cards are selected or every group is exhausted.
4. WHEN `balanceBy` is set THE SYSTEM SHALL select counts that differ by at most 1 between any two groups that were not exhausted.
5. WHEN there are `size` or fewer candidates THE SYSTEM SHALL select all of them and, if fewer than `size`, count warning `shortfall`.
6. THE SYSTEM SHALL write the selected cards in record order.

### Requirement 15: Catalog build

**User Story:** As a preference app author, I want recommendation items built by the same pipeline from their own input, so that results can rank real items with attribution.

#### Acceptance Criteria

1. WHEN `deck.catalog` is set THE SYSTEM SHALL read `catalog.input`, filter, map with `catalog.map` (`id`, `title`, `description`, `image`, `traits`, `source`), validate with `CatalogItemSchema`, drop duplicates, and sample with `catalog.select`.
2. IF a catalog item has no trait after mapping THEN THE SYSTEM SHALL drop it with reason `no-traits`.
3. WHEN `catalog.select.size` is absent THE SYSTEM SHALL keep every candidate up to 1000, and WHEN `catalog.select.seed` is absent THE SYSTEM SHALL use `deck.select.seed`.
4. WHEN `deck.catalog` is absent THE SYSTEM SHALL omit `catalog` from `deck.json`.

### Requirement 16: Deterministic output (invariant 9)

**User Story:** As a reviewer, I want the same config, data and seed to give a byte-identical `deck.json`, so that committed decks are reproducible and a diff means a real change.

#### Acceptance Criteria

1. THE SYSTEM SHALL assemble the deck as `{ schemaVersion: SCHEMA_VERSION, id: deck.id, cards, catalog?, build: { seed, size } }`, validate it with `parseDeck`, and serialise the **parsed** value with `stringifyDeck`.
2. IF `parseDeck` fails or `checkDeckAgainstConfig` returns issues on the assembled deck THEN THE SYSTEM SHALL fail with error `invalid-deck` and write no file.
3. WHEN two builds run with deep-equal config, byte-equal input files and the same seed THE SYSTEM SHALL produce byte-identical `deck.json` and byte-identical `deck.report.json`, on any machine and working directory.
4. THE SYSTEM SHALL NOT write timestamps, durations, absolute paths, host names or environment values into either file.

### Requirement 17: Build report

**User Story:** As a curator or Kiro, I want a machine-readable report of what the build kept, dropped and balanced, so that I can fix rules until the deck is healthy.

#### Acceptance Criteria

1. THE SYSTEM SHALL write `deck.report.json` in the shape defined in design "Build report", serialised with `stringifyCanonical` (sorted keys, 2-space indent, trailing newline).
2. THE SYSTEM SHALL report, for the deck and for the catalog: input path and format, counts `read`, `filteredOut`, `dropped`, `candidates`, `requested`, `selected`, drop counts by reason, up to 5 samples per reason, and balance groups with `available` and `selected` per key.
3. WHEN mode is `classification` THE SYSTEM SHALL report the expected-rule hit counts (Requirement 12.4) and the number of selected cards per action id.
4. THE SYSTEM SHALL report warnings `shortfall`, `image-without-alt`, `tags-truncated`, `deck-size-outside-recommended` (selected outside 20..30) and `unbalanced-answers` (classification, one action above 60% of selected cards), each with a count.
5. THE SYSTEM SHALL write the report only on a successful build, and warnings SHALL NOT fail the build.

### Requirement 18: `deck:build` CLI

**User Story:** As an app builder, I want one command with a stable contract, so that the template, CI and Kiro can build and check decks the same way.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide a TypeScript entry `bin/swiperkit-deck.ts` (package `bin` name `swiperkit-deck`), run with `tsx`, with the command `build` and options `--cwd <dir>`, `--config <file>`, `--out <file>`, `--report <file>`, `--check`, `--quiet` and `--help`; apps SHALL define `"deck:build": "tsx node_modules/@swiperkit/data/bin/swiperkit-deck.ts build"` and `"deck:check": "tsx node_modules/@swiperkit/data/bin/swiperkit-deck.ts build --check"`.
2. THE SYSTEM SHALL default `--cwd` to the process working directory, `--config` to the first existing of `swiper.config.ts`, `swiper.config.mts`, `swiper.config.mjs`, `swiper.config.js` in that directory, `--out` to `deck.json` and `--report` to `deck.report.json`, all resolved against `--cwd`.
3. THE SYSTEM SHALL load the config with one dynamic `import()` of the config file's URL (under `tsx`, which loads `.ts` config files and the extensionless imports of workspace packages, with no build step), use its `default` export or else its `config` export, and IF neither exists or the import throws THEN fail with error `config-load-failed`.
4. IF no config file exists at the resolved path THEN THE SYSTEM SHALL fail with error `config-not-found`; IF `--config`, `--out` or `--report` resolves outside `--cwd`, or an option is unknown or lacks its value, THEN THE SYSTEM SHALL fail with error `usage`.
5. WHEN the build succeeds THE SYSTEM SHALL write both files atomically (temporary file in the same directory, then rename) and print one summary line per file to stdout; WHEN it fails THE SYSTEM SHALL leave existing files untouched.
6. WHEN `--check` is given THE SYSTEM SHALL build in memory, write nothing, and compare the bytes with the existing files.
7. THE SYSTEM SHALL exit with `0` on success (warnings allowed), `1` on a build error, `2` on a usage error, and `3` WHEN `--check` finds a missing or different file.
8. THE SYSTEM SHALL print each error to stderr as `error <code>[ at <path>]: <message>` and each warning to stdout as `warning <code>: <message>`; `--quiet` SHALL suppress the summary and warnings only.

### Requirement 19: Error model

**User Story:** As a caller of the build API, I want typed errors instead of exceptions, so that the CLI and tools like the app generator can react to each failure.

#### Acceptance Criteria

1. THE SYSTEM SHALL return failures from `buildDeck` and `buildFromRecords` as `{ ok: false, errors: DataError[] }` with `DataError = { code, message, path?, details? }` and `code` from design "Error model".
2. THE SYSTEM SHALL NOT throw from any exported function for inputs of its declared types; file system and parse exceptions SHALL become `DataError`s.
3. THE SYSTEM SHALL keep error messages developer-facing and reference config paths and configured file paths, never absolute paths.

### Requirement 20: Property-based tests

**User Story:** As the crew, I want the build's guarantees covered by fast-check properties, so that a regression is caught before a deck is committed.

Each property runs over `buildFromRecords` with configs from `arbAppConfig` and records from `arbRecordFor(config)` (`@swiperkit/schema/testing`, swiper-schema Requirement 16), 0–300 records, both modes.

#### Acceptance Criteria

1. WHEN the same config, records and seed are built twice THE SYSTEM SHALL return identical `deckJson` and `reportJson` strings. PBT: `deck build is deterministic` (invariant 9, end to end).
2. WHEN `balanceBy` is set THE SYSTEM SHALL satisfy Requirement 14.4 and select `min(size, candidates)` cards. PBT: `balanced selection differs by at most one per group`.
3. WHEN a card is built from a record THE SYSTEM SHALL produce only fields the map declares, each equal to the value re-derived from that record by the map, and `source.id` equal to the record's `idField` value. PBT: `no record invents fields`.
4. WHEN any filter rule is applied to any record set THE SYSTEM SHALL not throw and SHALL satisfy `read = filteredOut + dropped + candidates`. PBT: `filter is total and every record is accounted for`.
5. WHEN mode is `classification` with `expected.rules` THE SYSTEM SHALL emit only cards whose `expected` equals `resolveExpected` on that card and never a card for which it is `null`. PBT: `cards no rule decides are dropped`.
6. WHEN any trait source of any form is evaluated over any record (arbitrary JSON: missing fields, strings, `null`, arrays, huge numbers) THE SYSTEM SHALL not throw and SHALL return a weight in `[0, 1]` or "omitted". PBT: `trait weight is in range or omitted, never throws`.
7. WHEN a source with `scale: [from, to]` and its twin with `scale: [to, from]` are evaluated over the same record THE SYSTEM SHALL omit both or return `w` and `w'` with `w' = 1 - w` before rounding (within 0.0001 after rounding). PBT: `reversed scale is the complement`.
8. WHEN a trait source is evaluated twice over the same record THE SYSTEM SHALL return identical results (also through `buildFromRecords`, Requirement 20.1). PBT: `trait evaluation is deterministic`.

## Non-functional requirements

| Id | Requirement |
|---|---|
| N1 | THE SYSTEM SHALL run on Node 26 with no network access and no runtime dependency beyond `@swiperkit/schema`, `@swiperkit/core` and Node built-ins; `tsx` (root devDependency) is only the loader that runs the CLI. |
| N2 | THE SYSTEM SHALL build a 100 000-record NDJSON input in under 30 s on a developer laptop, holding only candidates (not all raw records) in memory (one benchmark-style test with a generated file and a generous bound). |
| N3 | THE SYSTEM SHALL keep the pure pipeline (`src/pipeline/`) free of Node built-ins so it is testable without the file system. |
| N4 | THE SYSTEM SHALL sum, sort and iterate in fixed orders only (record order, code-point key order); no iteration over `Set`/`Map` insertion order from hash-dependent sources. |

## Engine invariants touched by this spec

| Invariant (structure.md) | Guarantee here | Requirement |
|---|---|---|
| 1. Every card has at least one valid action | cards carry no `actions` subset; all declared actions apply; deck passes `checkDeckAgainstConfig` | 11.1, 16.2 |
| 2. Every declared action resolves to a valid transition | every classification card has a declared `expected` | 12.1–12.3, 16.2 |
| 8. Rule evaluation is total | filter and expected rules run only through core's total evaluator | 1.3, 10.1, 20.4 |
| 9. Deck build is deterministic | end-to-end byte-identical `deck.json` and report | 16.1–16.4, 20.1 |
