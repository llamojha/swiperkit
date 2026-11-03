# Design: swiper-data

Implements ADR 0002 stages 1–2 (map, select) for `@swiperkit/data`, the Node-only deck build. Config, card and deck types come from `@swiperkit/schema` (swiper-schema design); the rule evaluator, path resolver and seeded random source come from `@swiperkit/core` (swiper-core design, "Build time vs run time"). This spec adds no type to the contract; it consumes it, including `stringifyCanonical` and `arbRecordFor` from the swiper-schema amendment of 2026-11-02.

## Overview

```text
swiper.config.ts ──import()──► parseAppConfig ──► config.deck (DeckConfig)
                                                    │
data/raw/<input> ──reader──► SourceRecord stream ──►│ collector (per record, in file order)
  json | jsonl | csv            { index, line?, value }
                                                    │  1 not-an-object?        drop
                                                    │  2 select.filter (raw)   filteredOut
                                                    │  3 map → card            drop missing-* / invalid-card
                                                    │  4 expected (classif.)   drop no-rule-matched / missing- / unknown-expected
                                                    │  5 duplicate id, dedupeBy drop duplicate-id / duplicate
                                                    ▼
                                   candidates (record order) ──select──► sample (balanceBy, size, seed) ──► record order
                                                    │
catalog.input ──reader──► same collector with catalog.map (no step 4) ──► catalog items
                                                    ▼
                    assemble { schemaVersion, id, cards, catalog?, build } ─► parseDeck ─► checkDeckAgainstConfig
                                                    ▼
                    stringifyDeck(parsed) ─► deck.json       report ─► stringifyCanonical ─► deck.report.json
```

- Two layers. `src/pipeline/` is pure (no Node built-ins, N3): it takes records and returns strings. `src/io/` and `src/cli.ts` do the file system, streaming and the process contract.
- One pass per input. The collector keeps only candidates and counters, so a large NDJSON file is never held in memory (N2).
- All randomness is `createRng(seed)` from core; all rule evaluation is `evaluateRule`; all path reads are `resolvePath` (Req 1.3).

## Module layout

```text
packages/data/
  package.json            name @swiperkit/data, bin { "swiperkit-deck": "./bin/swiperkit-deck.ts" },
                          dependencies @swiperkit/schema, @swiperkit/core (workspace:*)
  tsconfig.json           extends ../../tsconfig.base.json, references ../schema, ../core
  bin/swiperkit-deck.ts   run with tsx (D1); imports ../src/cli (extensionless) and calls main()
  src/
    index.ts              public re-exports only
    errors.ts             DataError, DataErrorCode, DropReason, WarningCode
    pipeline/
      values.ts           resolveText, resolveMeta, compileTemplate, renderTemplate, resolveTrait
      map.ts              mapCard, mapCatalogItem (returns card | drop reason + issue path)
      collect.ts          createCollector(section): push(record), finish() -> { candidates, counts, drops, samples, ruleHits }
      select.ts           selectCards(candidates, select, keyOf) -> { selected, groups }
      report.ts           BuildReport types, assembleReport, warnings
      build.ts            buildFromRecords (validate config, run sections, assemble, parse, check, stringify)
    io/
      paths.ts            resolveInsideApp (realpath containment), configured-path messages
      read-json.ts        JSON reader (whole file, recordsAt)
      read-ndjson.ts      streaming NDJSON reader (node:readline over a file stream)
      read-csv.ts         RFC 4180 parser, header nesting, number typing
      read.ts             readRecords(input, appDir) dispatch + size check + BOM strip
      write.ts            atomic write (tmp + rename), byte compare for --check
    build-deck.ts         buildDeck: parse config, stream both inputs into collectors, finish via build.ts
    cli.ts                parseArgs, runCli(argv, io), main()
  test/
    fixtures/             small domain-free inputs: alpha.json, alpha.jsonl, alpha.csv, nested.json, bad-*.csv
    *.test.ts             unit tests per module
    properties.test.ts    the five property tests (Req 20)
```

## Public API

```ts
// errors.ts
export type DataErrorCode =
  | "invalid-config" | "invalid-template"
  | "input-outside-app" | "input-not-found" | "input-too-large"
  | "invalid-json" | "records-not-array" | "csv-header-conflict" | "csv-parse-error"
  | "invalid-deck"
  | "config-not-found" | "config-load-failed" | "usage" | "write-failed";
export type DataError = { code: DataErrorCode; message: string; path?: (string | number)[]; details?: JsonValue };

export type DropReason =
  | "not-an-object" | "malformed-line"
  | "missing-id" | "missing-title" | "missing-source-id" | "invalid-card"
  | "no-rule-matched" | "missing-expected" | "unknown-expected"
  | "duplicate-id" | "duplicate" | "no-traits";
export type WarningCode =
  | "shortfall" | "image-without-alt" | "tags-truncated"
  | "deck-size-outside-recommended" | "unbalanced-answers";

// records
export type SourceRecord = { index: number; line?: number; value: unknown };

// readers (io/read.ts): async, streaming for jsonl
export function readRecords(input: Input, appDir: string): AsyncIterable<SourceRecord | { error: DataError }>;
export function parseCsv(text: string): Result<Record<string, JsonValue>[], DataError>;  // exported for tools and tests

// build
export type BuildOutput = { deck: Deck; deckJson: string; report: BuildReport; reportJson: string };
export type BuildResult = { ok: true; value: BuildOutput } | { ok: false; errors: DataError[] };

export function buildFromRecords(input: {
  config: unknown;                              // validated with parseAppConfig
  records: Iterable<SourceRecord>;
  catalogRecords?: Iterable<SourceRecord>;      // required when config.deck.catalog is set
}): BuildResult;                                 // pure, synchronous

export function buildDeck(input: { config: unknown; appDir: string }): Promise<BuildResult>; // reads files, writes nothing

// cli.ts
export type CliIo = { stdout(line: string): void; stderr(line: string): void; cwd: string };
export function runCli(argv: readonly string[], io: CliIo): Promise<0 | 1 | 2 | 3>;
```

`Result`, `JsonValue`, `Input`, `Deck`, `AppConfig`, `stringifyDeck` and `stringifyCanonical` are imported from `@swiperkit/schema` / `@swiperkit/core`; nothing is re-exported from them.

## Stage 1: map

### Text and value sources (`values.ts`)

| Source | Raw value `v` | Text result |
|---|---|---|
| field path `p` | `resolvePath(record, p)` | string → trimmed; finite number → `String(v)`; anything else → missing |
| `{ template: t }` | each `{path}` via `resolvePath` | every placeholder must give text (rule above), else the whole value is missing; `{{` → `{`, `}}` → `}` |
| `{ const: c }` | `c` | as for a field path; `null` → missing |

- Empty text after trimming is missing (Req 7.5). The one exception is `image.alt: { const: "" }`, kept as decorative (Req 9.4).
- Templates are compiled once per build (`compileTemplate`) into literal and path parts. A placeholder that is not a valid `FieldPathSchema` path, or a lone brace, fails the build with `invalid-template` before any input is read (Req 2.3).
- `meta[k]` keeps primitive types: trimmed non-empty string, finite number or boolean; otherwise the key is omitted (Req 7.6).

### Card fields (`map.ts`)

| Card field | From | Missing |
|---|---|---|
| `id` | text of `map.id` | drop `missing-id` |
| `title` | text of `map.title` | drop `missing-title` |
| `source.id` | text of `map.source.idField` | drop `missing-source-id` |
| `source.dataset` | `map.source.dataset` | (required by schema) |
| `source.url` | text of `map.source.url` | omitted |
| `description`, `explanation`, `glyph`, `category` | text | omitted |
| `image` | `{ src: text, alt: text }` | `src` missing → omitted; `alt` missing → omitted + warning `image-without-alt` |
| `tags` | array → string/finite-number elements as trimmed text, first occurrence kept, max 32 (`tags-truncated`); string → `[s]` | `[]` (schema default) |
| `traits[t]` | `resolveTrait` (below): `round4(clamp01((v − from) / (to − from)))` where `v` is the field, `a − b` or the mean; `const` as is | trait omitted |
| `meta[k]` | Req 7.6 | key omitted |
| `expected` | text of `map.expected`, only when `config.expected.from === "card"` | see stage 4 below |

`round4(w) = Math.round(w × 10000) / 10000`, then `-0 → 0` (Req 8.4). Rounding keeps `deck.json` short and stable across float formatting; four places are finer than any UI shows.

The mapped object is passed through `CardSchema.safeParse`. A failure drops the record with `invalid-card` and keeps the first issue path in the sample (Req 11.3). The build never truncates or rewrites a value to make it pass (Req 11.4): a 300-character title is a data problem the report shows.

**`resolveTrait(source, record)`** (amendment 2026-11-02, Req 8.1, 8.5–8.8). Total, pure, returns `number | undefined`:

1. `const` form: return it.
2. Read each named path with `resolvePath`; if any value is not `typeof "number"` with `Number.isFinite`, return `undefined`. Numeric strings do not count.
3. `v` = the field; `a − b` for `difference`; for `mean`, the sum accumulated in declared order divided by `fields.length` (no sort, no key iteration, so the result is bit-identical across runs).
4. If `v` is not finite (overflow of the sum or difference), return `undefined`.
5. `w = clamp01((v − from) / (to − from))`; if `w` is not finite return `undefined`; apply `round4` and normalise `-0`. For `from < to` and one field this is the pre-amendment arithmetic, so the committed decks are byte-identical. For `from > to` the same expression gives the falling weight, and `scale [to, from]` gives `1 − w` before rounding.

No other operator, no per-field scale, no thrown error: every failure path is `undefined` (trait omitted, card kept, no drop count).

Catalog items use `mapCatalogItem` with the same rules for `id`, `title`, `description`, `image`, `traits`, `source`, then `CatalogItemSchema`. An item with no traits is dropped with `no-traits` before schema validation (Req 15.2), so the reason is specific.

## Stage 2: select

### Per-record order in the collector

1. `value` not a plain object (`typeof v === "object" && v !== null && !Array.isArray(v)`) → drop `not-an-object`. NDJSON lines that fail `JSON.parse` arrive as drop `malformed-line` from the reader.
2. `select.filter` present and `evaluateRule(filter, value)` is false → `filteredOut += 1`.
3. `mapCard` → drop `missing-id` | `missing-title` | `missing-source-id` | `invalid-card`.
4. Classification only:
   - `expected.rules`: `a = resolveExpected(config.expected, card)`; record the index of the first matching rule for the report (computed with `evaluateRule` in the same order, so it always agrees with `a`); `a === null` → drop `no-rule-matched`; else `card.expected = a`.
   - `expected.from: "card"`: mapped `expected` missing → drop `missing-expected`; not a declared action id → drop `unknown-expected`.
5. `card.id` already seen → drop `duplicate-id`. `dedupeBy` set and `stringifyCanonical(resolvePath(card, dedupeBy))` already seen → drop `duplicate`; a missing value never dedupes (Req 13.3).
6. Otherwise append to `candidates` with its record `index`.

Exactly one outcome per record, so `read = filteredOut + dropped + candidates` (Req 10.4). Samples keep the first 5 records per reason: `{ index, line?, sourceId?, path? }`.

The filter runs on the raw record and `balanceBy` / `dedupeBy` on the mapped card (swiper-schema Q1, ADR 0002 "select").

### Sampling (`select.ts`)

```text
rng = createRng(select.seed)
if balanceBy is absent:
    picked = candidates.length <= size ? candidates : shuffle(candidates, rng).slice(0, size)
else:
    key(c) = balanceBy == "expected" ? c.expected
           : v = resolvePath(c, balanceBy); v = Array.isArray(v) ? v[0] : v
             (string | finite number) ? String(v) : ""
    groups = group candidates by key, keys sorted by code point
    for g in groups (sorted order): g.order = shuffle(g.cards, rng)   // one rng, consumed in key order
    picked = []
    for r = 0, 1, ... while picked.length < size and some g has g.order[r]:
        for g in groups (sorted order): if g.order[r] exists and picked.length < size: picked.push(g.order[r])
selected = picked sorted by record index
```

- Round-robin stops mid-round when `size` is reached, so two non-exhausted groups differ by at most 1 (Req 14.4).
- Group keys are sorted rather than taken in first-appearance order so that adding a record at the top of the file does not reshuffle every group.
- Output keeps record order (Req 14.6). The play order is the engine's job (stage 3); record order keeps `deck.json` diffs readable when a curator edits one record.
- Fewer candidates than `size` → all are selected and warning `shortfall` is recorded (Req 14.5).

Catalog: same algorithm with `catalog.select`, `size` defaulting to 1000 and `seed` to `deck.select.seed` (Req 15.3). `balanceBy: "expected"` on the catalog never reaches the build: `parseAppConfig` rejects it with schema code `catalog-balance-by-expected`, which the build reports as `invalid-config` (Req 2.4).

## Assembly and determinism (invariant 9)

```ts
const deck = { schemaVersion: SCHEMA_VERSION, id: config.deck.id, cards: selected,
               ...(catalog ? { catalog: selectedItems } : {}),
               build: { seed: config.deck.select.seed, size: config.deck.select.size } };
const parsed = parseDeck(deck);                         // fail -> invalid-deck
const issues = checkDeckAgainstConfig(parsed.value, config); // non-empty -> invalid-deck
const deckJson = stringifyDeck(parsed.value);           // the PARSED value: defaults applied
```

Why the output is byte-identical (Req 16.3):

| Source of variation | Removed by |
|---|---|
| Record order | readers yield file order; collector is single-pass in that order |
| Randomness | only `createRng(select.seed)`, consumed in a fixed order (key-sorted groups) |
| Object key order | `stringifyDeck` / `stringifyCanonical` sort keys by code point |
| Float formatting | weights rounded to 4 places; JSON number formatting is deterministic in V8 |
| Defaults | the parsed deck is stringified, so `tags: []` etc. are always present |
| Environment | no time, paths, host or env in output (Req 16.4); report paths are the configured relative paths |
| `-0` | normalised in `round4` |

## Build report

`deck.report.json`, canonical JSON. Counts are integers; nothing time- or machine-dependent.

```ts
export type SectionReport = {
  input: { path: string; format: "json" | "jsonl" | "csv" };   // as configured
  counts: { read: number; filteredOut: number; dropped: number; candidates: number; requested: number; selected: number };
  drops: Partial<Record<DropReason, number>>;                  // only non-zero reasons
  samples: Partial<Record<DropReason, { index: number; line?: number; sourceId?: string; path?: string }[]>>; // max 5 each
  balance?: { by: string; groups: { key: string; available: number; selected: number }[] }; // keys sorted
};
export type BuildReport = {
  reportVersion: 1;
  schemaVersion: string;
  appId: string; deckId: string; mode: "classification" | "preference"; seed: number;
  deck: SectionReport;
  catalog?: SectionReport;
  expected?: {                                                 // classification only
    rules?: { index: number; action: string; matched: number }[]; // matched = cards this rule decided (first match)
    undecided: number;                                         // = drops["no-rule-matched"]
    selectedByAction: Record<string, number>;                  // every declared action, 0 included
  };
  warnings: { code: WarningCode; count: number; message: string }[]; // sorted by code
};
```

| Warning | When |
|---|---|
| `shortfall` | `selected < requested` (deck or catalog), count = missing cards |
| `image-without-alt` | Req 9.4, count = records |
| `tags-truncated` | Req 11.2 |
| `deck-size-outside-recommended` | deck `selected` outside 20..30 (`app-authoring.md`) |
| `unbalanced-answers` | classification and one action holds more than 60% of selected cards |

Example (illustrative):

```json
{ "appId": "alpha-app", "deckId": "alpha", "mode": "classification", "reportVersion": 1, "schemaVersion": "0.1.0", "seed": 2026,
  "deck": { "input": { "format": "jsonl", "path": "data/raw/items.jsonl" },
            "counts": { "read": 1200, "filteredOut": 800, "dropped": 152, "candidates": 248, "requested": 24, "selected": 24 },
            "drops": { "missing-title": 31, "no-rule-matched": 117, "duplicate": 4 },
            "samples": { "missing-title": [{ "index": 3, "line": 4, "sourceId": "000123" }] },
            "balance": { "by": "expected", "groups": [{ "key": "everyday", "available": 160, "selected": 12 }, { "key": "occasional", "available": 88, "selected": 12 }] } },
  "expected": { "rules": [{ "index": 0, "action": "occasional", "matched": 90 }, { "index": 1, "action": "everyday", "matched": 162 }],
                "undecided": 117, "selectedByAction": { "everyday": 12, "occasional": 12 } },
  "warnings": [] }
```

(`matched` counts cards that reached stage 4; four of them were later removed as duplicates, which is why the sums differ from `candidates`.)

## CLI contract

```text
swiperkit-deck build [--cwd <dir>] [--config <file>] [--out <file>] [--report <file>] [--check] [--quiet]
swiperkit-deck --help
```

App `package.json` (D1, Producer decision 2026-11-02):

```json
"deck:build": "tsx node_modules/@swiperkit/data/bin/swiperkit-deck.ts build",
"deck:check": "tsx node_modules/@swiperkit/data/bin/swiperkit-deck.ts build --check"
```

The app lists `@swiperkit/data` as a devDependency (`workspace:*`), so the path exists in every app and the template. `tsx` is a root devDependency; pnpm puts the workspace root's `node_modules/.bin` on `PATH` for package scripts (task 4.4 verifies this). Packages keep extensionless relative imports; no `erasableSyntaxOnly` or `.ts`-extension rule is needed, and there is still no build step.

| Option | Default | Notes |
|---|---|---|
| `--cwd` | `process.cwd()` | the app folder; input paths resolve against it |
| `--config` | first of `swiper.config.ts`, `.mts`, `.mjs`, `.js` | must resolve inside `--cwd` |
| `--out` | `deck.json` | inside `--cwd` |
| `--report` | `deck.report.json` | inside `--cwd` |
| `--check` | off | build in memory, write nothing, compare bytes |
| `--quiet` | off | hides summary and warnings, never errors |

Loading: `await import(pathToFileURL(configPath).href)` inside the `tsx` process, then `mod.default ?? mod.config`. A thrown import or missing export → `config-load-failed` with the configured path and the error's message. This is the only dynamic import (Req 1.4); it imports the app's own file, which is how `next.config.ts` is loaded too.

| Exit | Meaning |
|---|---|
| `0` | built (or `--check` matched); warnings may be printed |
| `1` | build error (`invalid-config`, `invalid-template`, reader errors, `invalid-deck`, `config-not-found`, `config-load-failed`, `write-failed`) |
| `2` | usage error (`usage`: unknown option, missing value, path outside `--cwd`, unknown command) |
| `3` | `--check`: `deck.json` or `deck.report.json` missing or different |

Output lines:

```text
stdout  deck.json: 24 cards (1200 read, 800 filtered out, 152 dropped, 248 candidates)
stdout  deck.report.json: 0 warnings
stdout  warning shortfall: catalog selected 7 of 10 requested items
stderr  error invalid-config at deck.select.size: Number must be less than or equal to 1000
stderr  check: deck.json differs from a fresh build; run pnpm deck:build
```

Writes are atomic per file: write `<name>.tmp-<pid>` in the same directory, then `rename`. On any error before both temp files exist, nothing is renamed, so the committed files stay as they were (Req 18.5). Both temp files are written before either rename.

Vercel never runs this command: `deck.json` is committed and raw data may be git-ignored (`tech.md`). CI may run `deck:check` only where the raw data is committed.

## Error model

| Code | Raised by | When | Exit |
|---|---|---|---|
| `invalid-config` | build | `parseAppConfig` issue (path copied, schema code in `details.code`), including `records-at-format` and `catalog-balance-by-expected` | 1 |
| `invalid-template` | build | bad placeholder or lone brace (path of the template) | 1 |
| `input-outside-app` | reader | real path escapes the app folder | 1 |
| `input-not-found` | reader | missing or unreadable file | 1 |
| `input-too-large` | reader | json/csv over 512 MiB | 1 |
| `invalid-json` / `records-not-array` | JSON reader | Req 4.3 | 1 |
| `csv-header-conflict` / `csv-parse-error` | CSV reader | Req 6.3, 6.6 (`details: { line }`) | 1 |
| `invalid-deck` | build | `parseDeck` or `checkDeckAgainstConfig` issue (should not happen; it means a mapping bug or a contract gap) | 1 |
| `config-not-found` / `config-load-failed` | CLI | Req 18.3, 18.4 | 1 |
| `write-failed` | CLI | temp write or rename threw | 1 |
| `usage` | CLI | Req 18.4 | 2 |

Drops and warnings are not errors: they are report data. A build that keeps zero cards succeeds with an empty deck (the UI has an empty state, swiper-schema Req 8.4) and a `shortfall` warning; the curator decides.

All exported functions catch file system and parser exceptions and return `DataError`s (Req 19.2). Messages name config paths (`deck.select.size`) and configured file paths (`data/raw/items.jsonl`), never absolute paths (Req 19.3).

## Testing strategy

| Kind | What |
|---|---|
| Unit: readers | JSON root array, `recordsAt`, not-array, invalid JSON, BOM; NDJSON blank lines, CRLF, malformed line counted with line number; CSV quotes, `""`, multi-line field, dotted headers, header conflict, empty cell omitted, number typing table (`"007"`, `"1.50"`, `"1e3"`, `"9007199254740993"`, `"-0"`), unclosed quote |
| Unit: values | each value source, template with missing placeholder, escaped braces, booleans as missing text, `meta` type keeping, `scale` clamp both ends, reversed scale, `difference` and `mean` (2 and 8 fields; one field missing, a string, `null`, `NaN`/`Infinity`; overflow to `Infinity`), `round4`, `-0` |
| Unit: drops | one fixture per drop reason asserting reason, count and sample path; ordering when a record has two problems |
| Unit: select | balance tie and round-robin cut, `shortfall`, record-order output, catalog defaults |
| Unit: CLI | each exit code via `runCli` with a temp app dir under the test's tmp directory; atomic write leaves files untouched on error; `--check` mismatch → 3 |
| Golden | `test/fixtures/alpha/` builds to committed `expected.deck.json` and `expected.report.json` byte for byte |
| Static | `src/` has no `eval(`, `new Function`, `Math.random`, `Date`, `setTimeout`, `fetch(`; `src/pipeline/` has no `node:` import |
| Benchmark | generated 100 000-line NDJSON file under 30 s (N2) |
| Property | the five properties of Req 20 (below) |

| Property (name) | Generator | Check |
|---|---|---|
| `deck build is deterministic` | `arbAppConfig`, records from `arbRecord`, shuffled copies of the config object (key order) | two builds give identical `deckJson` and `reportJson` |
| `balanced selection differs by at most one per group` | configs with `balanceBy` (`"expected"` in classification, a field path in either), sizes 1..60 | per-group selected counts of non-exhausted groups differ ≤ 1; `selected = min(size, candidates)` |
| `no record invents fields` | configs with every optional map field, records with and without each field | every card key is declared by the map; each value equals the value re-derived from the card's source record; `source.id` equals the record's id text |
| `filter is total and every record is accounted for` | `arbRule` filters, `fc.anything()` records mixed with `arbRecord` | no throw; `read = filteredOut + dropped + candidates` for deck and catalog |
| `cards no rule decides are dropped` | classification configs with `expected.rules` | every card's `expected === resolveExpected(config.expected, card)` and is non-null; `undecided` equals the `no-rule-matched` drop count |

`arbRecord` needs to produce records that the generated map can read. The test builds the config first and then derives records from its field paths (`fc.record` over the paths used in `map`, `filter` and `dedupeBy`, each optional), so a meaningful share of records survive. That generator is `arbRecordFor(config)` in `@swiperkit/schema/testing` (swiper-schema Requirement 16, decision D6).

## Resolved decisions

All decided on 2026-11-02. D1 is the Producer's decision; D2, D4, D5 and D6 are the swiper-schema amendment of the same date; the rest are this spec's proposed answers, accepted by the Producer.

| # | Question | Decision | Date |
|---|---|---|---|
| D1 | How does `swiperkit-deck` load `swiper.config.ts` and the `@swiperkit/*` TypeScript sources it imports, with no build step? | `tsx` (root devDependency). `deck:build` runs `tsx node_modules/@swiperkit/data/bin/swiperkit-deck.ts build`; packages keep extensionless imports; no `erasableSyntaxOnly` or `.ts`-extension rules (Req 18.1, 18.3). | 2026-11-02 |
| D2 | The report needs the same canonical JSON as `stringifyDeck`. | swiper-schema exports `stringifyCanonical(value)` and defines `stringifyDeck` through it (schema Req 13.4–13.5, task 3.5). This package imports it for the report and dedupe keys; no local copy (Req 1.3, 13.2, 17.1). | 2026-11-02 |
| D3 | The schema names the line-delimited format `jsonl`; the brief says NDJSON. | Same format. Keep the schema's `jsonl` value, document it as NDJSON; no alias. | 2026-11-02 |
| D4 | `recordsAt` with `csv`/`jsonl`, and `balanceBy: "expected"` on the catalog, were accepted by the schema but meaningless. | swiper-schema rejects them with `records-at-format` and `catalog-balance-by-expected` (schema Req 7.10–7.11), so the app-definition hook catches them too; the build reports them as `invalid-config` (Req 2.4, 4.4). | 2026-11-02 |
| D5 | swiper-schema Req 7.8 vs its design on `catalog.input`. | The catalog has its own input; schema Req 7.8 names `catalog.input` (amendment). No change here. | 2026-11-02 |
| D6 | `arbRecord()` has no parameters, so most generated records miss the generated map's fields. | `arbRecordFor(config)` in `@swiperkit/schema/testing` (schema Req 16, task 5.6). The property tests that need it run in group 3 (tasks 3.9–3.13). | 2026-11-02 |
| D7 | Should selected cards keep record order or the shuffled sample order? | Record order (Req 14.6). The engine orders play; record order keeps diffs small when one record changes. | 2026-11-02 |
| D8 | Balance by group: equal counts (strict) or "as equal as possible"? | As equal as possible (differ by at most 1, small groups exhausted). The report shows `available` per group instead of shrinking the deck silently. | 2026-11-02 |
| D9 | Should the build round trait weights? | Yes, to 4 places (Req 8.4). | 2026-11-02 |
| D10 | Where does `bin` point, and who adds the root `tsconfig.json` reference? | Engine owns `packages/data/package.json` (bin → `bin/swiperkit-deck.ts`). The Producer adds the root `tsconfig.json` reference when the package lands; `vitest.config.ts` already includes `packages/*/test/**/*.test.ts`. | 2026-11-02 |
| D11 | Hotlinked image URLs: should the build check them? | No. The build is offline. Image licence and self-hosting stay with the Curator (swiper-schema Q9). | 2026-11-02 |

No open questions remain.
