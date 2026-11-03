# Design: swiper-schema

Implements ADR 0002 (stages 1–5 as data) for `@swiperkit/schema`. The public API below is the **contract**: changes go through the Spec Architect and need Producer approval (`crew.md`).

> **Amendment 2026-11-02** (Producer-approved; see "Amendment 2026-11-02" at the end). Adds `stringifyCanonical`, the deck-config checks `records-at-format` and `catalog-balance-by-expected`, the `catalog.input` wording, and `arbRecordFor(config)`. Groups 1–2 are unchanged.

## Overview

```text
deck.config.ts ─┐
                ├─► AppConfigSchema ──► @swiperkit/data (build: map, select)  ──► deck.json
swiper.config.ts┘                  └─► @swiperkit/core (run: order, effects, result)
deck.json ────────► DeckSchema ─────► checkDeckAgainstConfig ─► core.createEngine
localStorage ─────► SessionSnapshotSchema ─► core.restore
```

- Runtime dependency: `zod@^4` only. No React, Next.js, Node built-ins or app imports.
- Every schema is strict (`z.strictObject`): unknown keys are errors, so typos in generated configs fail.
- Types are `z.output<>` of the schemas. `*Input` types are `z.input<>` (defaults optional).

## Module layout

| File | Exports |
|---|---|
| `src/version.ts` | `SCHEMA_VERSION`, `SchemaVersionSchema`, `isCompatibleVersion` |
| `src/primitives.ts` | `JsonPrimitiveSchema`, `JsonValueSchema`, `FieldPathSchema`, `IdSchema`, `ActionIdSchema`, `TraitIdSchema`, `CardIdSchema`, `FunctionNameSchema` |
| `src/rule.ts` | `RuleSchema`, `ConditionSchema`, `MAX_RULE_DEPTH`, `RULE_OPERATORS` |
| `src/action.ts` | `ActionSchema`, `DirectionSchema`, `RESERVED_KEYS` |
| `src/effect.ts` | `EffectSchema`, `EFFECT_PRIMITIVES` |
| `src/deck-config.ts` | `ValueSourceSchema`, `TraitSourceSchema`, `CardMapSchema`, `CatalogMapSchema`, `SelectSchema`, `InputSchema`, `DeckConfigSchema` |
| `src/card.ts` | `CardSchema`, `CatalogItemSchema`, `DeckSchema` |
| `src/app-config.ts` | `TraitDefSchema`, `TraitsSchema`, `ExpectedSchema`, `FeedbackSchema`, `OrderSchema`, `ResultStrategySchema`, `ThemeRefSchema`, `AppConfigSchema` |
| `src/session.ts` | `SessionStateSchema`, `SessionSnapshotSchema`, `OutcomeSchema` |
| `src/canonical.ts` | `stringifyCanonical` (amendment 2026-11-02) |
| `src/api.ts` | `parse*`, `checkDeckAgainstConfig`, `collectFunctionRefs`, `stringifyDeck`, `define*`, `formatPath` |
| `src/index.ts` | re-exports the above; nothing else is public |
| `src/testing.ts` | fast-check arbitraries, exported as subpath `@swiperkit/schema/testing` (dev only) |

## Versioning

```ts
export const SCHEMA_VERSION = "0.1.0" as const;
export const SchemaVersionSchema: z.ZodType<string>; // semver; refine(isCompatibleVersion) -> code "unsupported-schema-version"
export function isCompatibleVersion(v: string, current?: string): boolean;
```

| Current | Accepts |
|---|---|
| `0.m.p` | `0.m.*` (pre-1.0: a minor bump is breaking) |
| `M.m.p`, `M >= 1` | `M.0.* … M.m.*` |

Bump rules: patch for doc or message changes; minor (pre-1.0) for any field added, removed or retyped. The version moves to `1.0.0` at the API freeze (~Nov 20).

## Primitives

```ts
export const JsonPrimitiveSchema = z.union([z.string(), z.number().finite(), z.boolean(), z.null()]);
export const JsonValueSchema: z.ZodType<JsonValue>;            // recursive, finite numbers, depth <= 32
export const FieldPathSchema = z.string()
  .regex(/^[A-Za-z_$][A-Za-z0-9_$-]*(\.[A-Za-z0-9_$-]+)*$/)
  .refine(p => !p.split(".").some(s => s === "__proto__" || s === "prototype" || s === "constructor"));
export const IdSchema          = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);   // app, deck, theme ids
export const ActionIdSchema    = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
export const TraitIdSchema     = ActionIdSchema;
export const CardIdSchema      = z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
export const FunctionNameSchema= z.string().regex(/^[a-z][a-zA-Z0-9-]{0,47}$/);

export type JsonPrimitive = z.output<typeof JsonPrimitiveSchema>;
export type JsonValue = JsonPrimitive | JsonValue[] | { [k: string]: JsonValue };
export type FieldPath = z.output<typeof FieldPathSchema>;
export type ActionId  = z.output<typeof ActionIdSchema>;
export type TraitId   = z.output<typeof TraitIdSchema>;
export type CardId    = z.output<typeof CardIdSchema>;
```

`JsonValue` and `Rule` are the two recursive types. Use Zod 4 getter recursion so they are inferred; if inference fails, the hand-written type is allowed only with a type-level equality test (Requirement 14.1).

## Rule language

```ts
export const MAX_RULE_DEPTH = 8;
export const RULE_OPERATORS = ["eq", "in", "lt", "gt", "between", "exists", "contains"] as const;

const Num = z.number().finite();
export const ConditionSchema = z.union([
  z.strictObject({ field: FieldPathSchema, eq: JsonPrimitiveSchema }),
  z.strictObject({ field: FieldPathSchema, in: z.array(JsonPrimitiveSchema).min(1).max(256) }),
  z.strictObject({ field: FieldPathSchema, lt: Num }),
  z.strictObject({ field: FieldPathSchema, gt: Num }),
  z.strictObject({ field: FieldPathSchema, between: z.tuple([Num, Num]).refine(([a, b]) => a <= b) }),
  z.strictObject({ field: FieldPathSchema, exists: z.boolean() }),
  z.strictObject({ field: FieldPathSchema, contains: JsonPrimitiveSchema }),
]);
export const RuleSchema: z.ZodType<Rule>;   // Condition | { all: Rule[] } | { any: Rule[] } | { not: Rule }
                                            // children max 32; superRefine depth <= MAX_RULE_DEPTH -> "rule-too-complex"
export type Condition = z.output<typeof ConditionSchema>;
export type Rule = Condition | { all: Rule[] } | { any: Rule[] } | { not: Rule };
```

Semantics (evaluation is in swiper-core, Requirement 6) in one table:

| Operator | True when the resolved value `v` … | Missing `v` (`undefined`/`null`) |
|---|---|---|
| `eq: x` | `v === x` (primitives only, `NaN` never equal) | false |
| `in: xs` | `v` is a primitive and `xs.includes(v)` (strict) | false |
| `lt: n` / `gt: n` | `typeof v === "number"`, finite, `v < n` / `v > n` | false |
| `between: [a,b]` | finite number and `a <= v <= b` | false |
| `exists: b` | `(v !== undefined && v !== null) === b` | `exists:false` → true |
| `contains: x` | array with an element `=== x`, or string `v` and string `x` with `v.includes(x)` | false |
| `all: []` / `any: []` | true / false | n/a |
| `not: r` | `!eval(r)` (so `not` over a missing field is true) | n/a |

## Actions and effects

```ts
export const DirectionSchema = z.enum(["left", "right", "up", "down"]);
export const RESERVED_KEYS = ["Enter", " ", "Tab", "Escape"] as const;
export const ActionSchema = z.strictObject({
  id: ActionIdSchema,
  label: z.string().min(1).max(40),          // user-facing, plain words
  direction: DirectionSchema,
  key: z.string().min(1).max(20),            // KeyboardEvent.key, e.g. "ArrowLeft"
  hint: z.string().max(80).optional(),       // optional longer accessible description
});
export type Action = z.output<typeof ActionSchema>;

export const EFFECT_PRIMITIVES = ["score", "streak", "tally", "review", "traits", "flag", "custom"] as const;
export const EffectSchema = z.union([
  z.strictObject({ score: z.number().finite() }),
  z.strictObject({ streak: z.enum(["increment", "reset"]) }),
  z.strictObject({ tally: FieldPathSchema }),
  z.strictObject({ review: z.literal(true) }),
  z.strictObject({ traits: z.number().min(-1).max(1) }),
  z.strictObject({ flag: IdSchema }),
  z.strictObject({ custom: FunctionNameSchema, args: JsonValueSchema.optional() }),
]);
export type Effect = z.output<typeof EffectSchema>;
const EffectListSchema = z.array(EffectSchema).max(16);
```

## Deck config (stages 1–2, executed by `@swiperkit/data`)

```ts
export const ValueSourceSchema = z.union([
  FieldPathSchema,                                        // "product_name"
  z.strictObject({ template: z.string().min(1).max(500) }), // "{brands} · {quantity}"; any missing placeholder => value missing
  z.strictObject({ const: JsonPrimitiveSchema }),
]);
// Amendment 2026-11-02 (ADR 0002 stage 1): reversed scale, difference and mean. Names are not new
// keys except `fields` and `combine`; the shape was approved by the Producer.
const ScaleSchema = z.tuple([Num, Num])
  .refine(([from, to]) => from !== to, { message: "scale bounds must differ", params: { code: "bad-scale" } });
export const TraitSourceSchema = z.union([
  z.strictObject({ field: FieldPathSchema, scale: ScaleSchema }),
  z.strictObject({ fields: z.tuple([FieldPathSchema, FieldPathSchema]), combine: z.literal("difference"), scale: ScaleSchema }),
  z.strictObject({ fields: z.array(FieldPathSchema).min(2).max(8), combine: z.literal("mean"), scale: ScaleSchema }),
  z.strictObject({ const: z.number().min(0).max(1) }),
]);
// value v = field | a - b | mean(fields); w = clamp01((v - from) / (to - from)).
// from > to is valid (falling weight); from == to is the `bad-scale` issue. Any field that is
// missing or not a finite number, or a non-finite v, => trait omitted (evaluated by swiper-data).
// Schema issue codes at the trait source: `bad-scale` (scale path), `bad-fields-count` (fields path),
// `unknown-combine` (combine path). Zod's union error is mapped by `formatIssues` to the closest branch
// chosen by the discriminating key (`field`, `fields`/`combine`, `const`), so the path is the one the
// curator wrote, not a union-wide message.
// `parseDeckConfig` and `parseAppConfig` also accept all four forms in `catalog.map.traits`.

export const InputSchema = z.strictObject({
  path: z.string().min(1),                               // relative to the app folder, e.g. "data/raw/items.json"
  format: z.enum(["json", "jsonl", "csv"]),
  recordsAt: FieldPathSchema.optional(),                 // json only: path to the array of records
});

export const CardMapSchema = z.strictObject({
  id: FieldPathSchema,                                   // required
  title: ValueSourceSchema,                              // required
  description: ValueSourceSchema.optional(),
  explanation: ValueSourceSchema.optional(),
  image: z.union([
    ValueSourceSchema,                                   // shorthand: { src: <source>, alt: { const: "" } } (Req 7.9)
    z.strictObject({ src: ValueSourceSchema, alt: ValueSourceSchema }),
  ]).optional(),
  glyph: ValueSourceSchema.optional(),
  category: ValueSourceSchema.optional(),
  tags: FieldPathSchema.optional(),                      // array of strings, or a single string => [string]
  traits: z.record(TraitIdSchema, TraitSourceSchema).optional(),
  meta: z.record(IdSchema, ValueSourceSchema).optional(),
  expected: ValueSourceSchema.optional(),                // used with expected: { from: "card" }
  source: z.strictObject({ dataset: IdSchema, idField: FieldPathSchema, url: ValueSourceSchema.optional() }),
});
export const CatalogMapSchema = CardMapSchema
  .pick({ id: true, title: true, description: true, image: true, source: true })
  .extend({ traits: z.record(TraitIdSchema, TraitSourceSchema).refine(r => Object.keys(r).length > 0) });

export const SelectSchema = z.strictObject({
  filter: RuleSchema.optional(),                         // evaluated over the RAW record (ADR 0002, Resolved Q1)
  balanceBy: z.union([z.literal("expected"), FieldPathSchema]).optional(), // over the mapped card
  size: z.number().int().min(1).max(1000),
  seed: z.number().int().min(0).max(0xffffffff),
  dedupeBy: FieldPathSchema.optional(),                  // over the mapped card; first kept wins
});

export const DeckConfigSchema = z.strictObject({
  id: IdSchema,
  input: InputSchema,
  map: CardMapSchema,
  select: SelectSchema,
  catalog: z.strictObject({ input: InputSchema, map: CatalogMapSchema, select: SelectSchema.partial({ size: true, seed: true }).optional() }).optional(),
}).superRefine(deckConfigChecks);                        // records-at-format, catalog-balance-by-expected (Req 7.10, 7.11)
export type DeckConfig = z.output<typeof DeckConfigSchema>;
export type DeckConfigInput = z.input<typeof DeckConfigSchema>;
```

`deckConfigChecks` (amendment 2026-11-02) runs inside `DeckConfigSchema`, so both `parseDeckConfig` and `parseAppConfig` (path prefix `deck`) report it:

| Code | Check | Req |
|---|---|---|
| `records-at-format` | `input.recordsAt` and `catalog.input.recordsAt` only with `format: "json"`; issue at that `recordsAt` path | 7.10 |
| `catalog-balance-by-expected` | `catalog.select.balanceBy !== "expected"`; issue at `["catalog", "select", "balanceBy"]` | 7.11 |

The mapping algorithm, readers, filter, balance, dedupe, seeded sample and `deck.report.json` belong to the `swiper-data` spec. This spec fixes only their config types.

## Cards and deck.json

```ts
const ImageSchema = z.strictObject({ src: z.string().min(1).max(2048), alt: z.string().max(300) }); // alt "" = decorative
const SourceRefSchema = z.strictObject({ dataset: IdSchema, id: z.string().min(1).max(256), url: z.string().max(2048).optional() });

export const CardSchema = z.strictObject({
  id: CardIdSchema,
  title: z.string().min(1).max(200),
  description: z.string().max(500).optional(),
  explanation: z.string().max(1000).optional(),
  image: ImageSchema.optional(),
  glyph: z.string().min(1).max(16).optional(),           // decorative symbol fallback when there is no image
  category: z.string().min(1).max(64).optional(),
  tags: z.array(z.string().min(1).max(64)).max(32).default([]),
  traits: z.record(TraitIdSchema, z.number().min(0).max(1)).default({}),
  meta: z.record(IdSchema, JsonPrimitiveSchema).default({}),
  expected: ActionIdSchema.optional(),
  actions: z.array(ActionIdSchema).min(1).max(4).optional(), // unique; default = all declared actions
  source: SourceRefSchema,
});
export const CatalogItemSchema = z.strictObject({
  id: CardIdSchema, title: z.string().min(1).max(200), description: z.string().max(500).optional(),
  image: ImageSchema.optional(),
  traits: z.record(TraitIdSchema, z.number().min(0).max(1)).refine(r => Object.keys(r).length > 0),
  source: SourceRefSchema,
});
export const DeckSchema = z.strictObject({
  schemaVersion: SchemaVersionSchema,
  id: IdSchema,
  cards: z.array(CardSchema).max(1000),                  // unique ids (superRefine)
  catalog: z.array(CatalogItemSchema).max(1000).optional(), // unique ids
  build: z.strictObject({ seed: z.number().int(), size: z.number().int() }).optional(), // no timestamps: keeps builds byte-identical
});
export type Card = z.output<typeof CardSchema>;
export type CatalogItem = z.output<typeof CatalogItemSchema>;
export type Deck = z.output<typeof DeckSchema>;
```

## App config (`swiper.config.ts`)

```ts
export const TraitDefSchema = z.strictObject({ id: TraitIdSchema, label: z.string().min(1).max(40), description: z.string().max(200).optional() });
// prior: neutral pseudo-exposure in the trait score (ADR 0002 normalisation, swiper-core Req 10).
// z.number() already rejects NaN and ±Infinity in Zod 4; the explicit check keeps that a tested guarantee.
const PriorSchema = z.number().min(0).refine(Number.isFinite).default(1);
const traitsSchema = (min: 0 | 1) =>
  z.strictObject({ prior: PriorSchema, items: z.array(TraitDefSchema).min(min).max(24) });
export const TraitsSchema = traitsSchema(1);

export const ExpectedRuleSchema = z.strictObject({ when: RuleSchema, action: ActionIdSchema });
export const ExpectedSchema = z.union([
  z.strictObject({ from: z.literal("card") }),
  z.strictObject({ rules: z.array(ExpectedRuleSchema).min(1).max(64), otherwise: z.literal("skip-card") }),
]);

export const FeedbackSchema = z.strictObject({ timing: z.enum(["pause", "inline", "end", "none"]) });

export const OrderSchema = z.discriminatedUnion("strategy", [
  z.strictObject({ strategy: z.literal("sequential") }),
  z.strictObject({ strategy: z.literal("shuffle"),  seed: z.number().int().min(0).max(0xffffffff).optional() }),
  z.strictObject({ strategy: z.literal("balanced"), by: FieldPathSchema.default("category") }),
  z.strictObject({ strategy: z.literal("adaptive"), seed: z.number().int().min(0).max(0xffffffff).optional() }),
  z.strictObject({ strategy: z.literal("custom"),   name: FunctionNameSchema }),
]);
// seed present => overrides the session seed (reproducible demos)

export const ResultStrategySchema = z.discriminatedUnion("strategy", [
  z.strictObject({ strategy: z.literal("score-summary") }),
  z.strictObject({ strategy: z.literal("category-breakdown"), by: FieldPathSchema.default("category") }),
  z.strictObject({
    strategy: z.literal("trait-profile"),
    archetypes: z.record(TraitIdSchema, z.string().min(1).max(60)), // one per declared trait
    blends: z.record(z.string().regex(/^[a-z][a-z0-9-]*\+[a-z][a-z0-9-]*$/), z.string().min(1).max(60)).optional(),
    blendGap: z.number().min(0).max(1).default(0.1),
    fallback: z.string().min(1).max(60),                    // shown when no trait is above neutral
  }),
  z.strictObject({ strategy: z.literal("recommend"), topN: z.number().int().min(1).max(10).default(3) }),
  z.strictObject({ strategy: z.literal("custom"), name: FunctionNameSchema, args: JsonValueSchema.optional() }),
]);

export const ThemeRefSchema = z.strictObject({
  id: IdSchema,
  variants: z.array(z.strictObject({ id: IdSchema, label: z.string().min(1).max(40) })).max(8).optional(),
});

const Base = {
  schemaVersion: SchemaVersionSchema,
  app: z.strictObject({ id: IdSchema, name: z.string().min(1).max(60), instruction: z.string().min(1).max(160), description: z.string().max(500).optional() }),
  deck: DeckConfigSchema,
  actions: z.array(ActionSchema).min(2).max(4),
  feedback: FeedbackSchema.optional(),                      // default by mode, applied in a transform
  order: OrderSchema,
  result: z.array(ResultStrategySchema).min(1).max(4),
  theme: ThemeRefSchema,
  copy: z.record(z.string().regex(/^[a-z][a-zA-Z0-9.-]*$/), z.string().max(300)).optional(),
};
const ClassificationConfigSchema = z.strictObject({
  ...Base,
  mode: z.literal("classification"),
  traits: traitsSchema(0).optional(),                       // no prior applies when omitted: no traits to score
  expected: ExpectedSchema,
  effects: z.strictObject({ onCorrect: EffectListSchema, onWrong: EffectListSchema }),
});
const PreferenceConfigSchema = z.strictObject({
  ...Base,
  mode: z.literal("preference"),
  traits: TraitsSchema,
  effects: z.record(ActionIdSchema, EffectListSchema),      // keys == action ids (superRefine)
});
export const AppConfigSchema = z
  .discriminatedUnion("mode", [ClassificationConfigSchema, PreferenceConfigSchema])
  .superRefine(crossFieldChecks)                            // table below
  .transform(applyModeDefaults);                            // feedback default by mode

export type AppConfig = z.output<typeof AppConfigSchema>;
export type AppConfigInput = z.input<typeof AppConfigSchema>;
export type ClassificationConfig = Extract<AppConfig, { mode: "classification" }>;
export type PreferenceConfig = Extract<AppConfig, { mode: "preference" }>;
export type Expected = z.output<typeof ExpectedSchema>;
export type OrderConfig = z.output<typeof OrderSchema>;
export type ResultStrategyConfig = z.output<typeof ResultStrategySchema>;
export type TraitDef = z.output<typeof TraitDefSchema>;
export type Traits = z.output<typeof TraitsSchema>;  // { prior: number; items: TraitDef[] }, prior defaulted
export type ThemeRef = z.output<typeof ThemeRefSchema>;
```

### Cross-field checks (`crossFieldChecks`)

| Code | Check | Req |
|---|---|---|
| `duplicate-action-id` / `duplicate-direction` / `duplicate-key` | unique within `actions` | 3.3 |
| `reserved-key` | `key` not in `RESERVED_KEYS` | 3.4 |
| `effects-action-mismatch` | preference: `Object.keys(effects)` equals action ids | 4.3 |
| `traits-sum-out-of-range` | sum of `traits` coefficients in each effect list is in `[-1, 1]` | 4.5 |
| `unknown-action` | `expected.rules[].action` is declared | 6.2 |
| `missing-expected-map` | `expected.from === "card"` requires `deck.map.expected` | 6.3 |
| `unknown-trait` | `deck.map.traits` / `deck.catalog.map.traits` keys are declared trait ids | 7.5 |
| `bad-scale` / `bad-fields-count` / `unknown-combine` | trait source forms of Requirement 7.12–7.16 (raised by `TraitSourceSchema`, reported at the paths named there, under `deck.map.traits` and `deck.catalog.map.traits`) | 7.12–7.16 |
| `balance-by-expected` | `select.balanceBy === "expected"` only in classification | 7.7 |
| `duplicate-trait` | unique ids in `traits.items` | 11.5 |
| `duplicate-strategy` | each non-`custom` result strategy at most once | 10.2 |
| `strategy-mode-mismatch` | score-summary, category-breakdown: classification only; trait-profile, recommend: preference only | 10.3 |
| `missing-tally` | category-breakdown `by` has a matching `{ tally: by }` effect | 10.4 |
| `archetype-coverage` / `bad-blend-key` | archetypes keyed by every id in `traits.items`; blend `a+b` has both declared and `a` before `b` | 10.5 |
| `missing-catalog-map` | recommend requires `deck.catalog` | 9.5 |
| `duplicate-variant` | unique theme variant ids | 11.2 |

## Session snapshot (persisted format)

The state's meaning is specified in swiper-core design ("Session state"). The schema owns its validator because `localStorage` is untrusted input.

```ts
export const OutcomeSchema = z.strictObject({
  cardId: CardIdSchema, actionId: ActionIdSchema, step: z.number().int().min(1),
  correct: z.boolean().nullable(), expected: ActionIdSchema.nullable(),
  pointsDelta: Num, points: Num, streak: z.number().int().min(0),
  traitDeltas: z.array(z.strictObject({ trait: TraitIdSchema, delta: Num })),
  review: z.boolean(), explanation: z.string().nullable(),
});
export const SessionStateSchema = z.strictObject({
  format: z.literal(1),
  appId: IdSchema, deckId: IdSchema, seed: z.number().int().min(0).max(0xffffffff),
  phase: z.enum(["answering", "feedback", "complete"]),
  queue: z.array(CardIdSchema), current: CardIdSchema.nullable(),
  answers: z.array(z.strictObject({ cardId: CardIdSchema, actionId: ActionIdSchema, correct: z.boolean().nullable() })),
  points: Num, streak: z.number().int().min(0), bestStreak: z.number().int().min(0),
  tallies: z.record(FieldPathSchema, z.record(z.string(), z.record(z.string(), z.number().int().min(0)))),
  review: z.array(CardIdSchema), flags: z.record(IdSchema, z.array(CardIdSchema)),
  profile: z.record(TraitIdSchema, Num), exposure: z.record(TraitIdSchema, z.number().min(0)),
  custom: z.record(FunctionNameSchema, JsonValueSchema),
  lastOutcome: OutcomeSchema.nullable(),
});
export const SessionSnapshotSchema = z.strictObject({
  kind: z.literal("swiperkit-session"), schemaVersion: SchemaVersionSchema,
  fingerprint: z.string().regex(/^[0-9a-f]{8}$/), state: SessionStateSchema,
});
export type SessionState = z.output<typeof SessionStateSchema>;
export type Outcome = z.output<typeof OutcomeSchema>;
export type SessionSnapshot = z.output<typeof SessionSnapshotSchema>;
```

## Functions

```ts
export type Issue = { code: string; path: (string | number)[]; message: string };
export type ParseResult<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };

export function parseAppConfig(input: unknown): ParseResult<AppConfig>;
export function parseDeckConfig(input: unknown): ParseResult<DeckConfig>;
export function parseDeck(input: unknown): ParseResult<Deck>;
export function parseSessionSnapshot(input: unknown): ParseResult<SessionSnapshot>;
export function checkDeckAgainstConfig(deck: Deck, config: AppConfig): Issue[];
export function collectFunctionRefs(config: AppConfig): { effects: string[]; selectors: string[]; results: string[] };
export function stringifyCanonical(value: JsonValue): string;      // amendment 2026-11-02 (Req 13.4)
export function stringifyDeck(deck: Deck): string;                 // = stringifyCanonical(deck)
export function formatPath(path: Issue["path"]): string;              // ["cards", 2, "id"] -> "cards[2].id"
export function defineAppConfig<const T extends AppConfigInput>(config: T): T;
export function defineDeckConfig<const T extends DeckConfigInput>(config: T): T;
```

- `parse*` wrap `safeParse` in `try/catch` so even a throwing getter or cycle yields `{ ok: false, issues: [{ code: "unparseable", path: [] }] }` (Requirement 2.4).
- Zod issue codes map to `Issue.code`: custom refinements use the codes in the table above; built-in Zod failures use `invalid-type`, `invalid-value`, `too-small`, `too-big`, `unrecognized-key`, `invalid-format`.
- `checkDeckAgainstConfig` codes: `unknown-action`, `missing-expected`, `unplayable-expected`, `unknown-trait`, `missing-catalog`, `deck-id-mismatch`.
- `stringifyCanonical`: recursive key sort by code point, `JSON.stringify(sorted, null, 2) + "\n"`; arrays keep their order. `stringifyDeck(d)` is `stringifyCanonical(d)`. Parsed decks have defaults applied, so the build must stringify the **parsed** deck to keep output canonical. `@swiperkit/data` uses `stringifyCanonical` for `deck.report.json` and for `dedupeBy` equality; core's `serialize` may reuse it.

## Testing strategy

| Kind | What |
|---|---|
| Fixtures | `test/fixtures/valid/*.json` (one classification, one preference, empty deck) parse; `test/fixtures/invalid/*.json` each fail with one named code and path |
| Property | `arbAppConfig()` generates only valid configs: `parseAppConfig` accepts 100% (proves arbitraries and refinements agree) |
| Property | `stringifyDeck` / `stringifyCanonical` round trip and deep-equal ⇒ identical string (Req 13) |
| Property | `arbRecordFor(config)`: plain JSON objects; over a fixed-seed run every read path is both present and absent at least once (Req 16) |
| Property | `parse*` never throws on `fc.anything()` (Req 2.4) |
| Type | `expectTypeOf<Rule>().toEqualTypeOf<z.output<typeof RuleSchema>>()` if `Rule` is hand-written |
| Static | scan `src/` for `eval(`, `new Function`, `Function(` (N2) |

`@swiperkit/schema/testing` exports `arbAppConfig({ mode? })`, `arbDeckFor(config, { min: 1, max: 50 })`, `arbRule({ maxDepth })`, `arbRecord()`, `arbRecordFor(config, { section? })` (amendment 2026-11-02, Req 16), `arbActionSequence(config, deck)` (includes unknown ids and actions after completion). Core property tests reuse them (testing.md: 1–50 cards, 2–4 actions, both modes). This needs a `"./testing"` entry in `packages/schema/package.json` `exports` (Engine-owned file); `fast-check` is already a root devDependency.

## Resolved decisions

All decided on 2026-11-02 and recorded in ADR 0002 (commit 2f2e9f1) unless noted.

| # | Question | Decision | Date |
|---|---|---|---|
| Q1 | What does `select.filter` see? | The raw record; `balanceBy` and `dedupeBy` see the mapped card (Req 7.6) | 2026-11-02 |
| Q2 | Expected rule on `nutriscore`, which is not a card field | Rules run over the mapped card; extra values go through `map.meta` and are read as `meta.<key>` (ADR example uses `meta.nutriscore`) | 2026-11-02 |
| Q3 | Where do expected rules live? | `swiper.config.ts`; `deck:build` loads the composed app config, which nests the deck config as `deck` | 2026-11-02 |
| Q4 | Cards need a category | Optional `map.category` / `card.category` (in the ADR map example) | 2026-11-02 |
| Q5 | Separate `quiz` mode? | No. Quiz is `classification` with `feedback.timing: "pause"` (Req 4.1) | 2026-11-02 |
| Q6 | Source of `recommend` items | `deck.catalog`, built from `deckConfig.catalog` (Req 7.8) | 2026-11-02 |
| Q7 | Unbounded `traits` coefficient | Each coefficient and each per-list sum in `[-1, 1]`; the value is a coefficient, not a sign (Req 4.5) | 2026-11-02 |
| Q10 | Shape of `traits` given `traits.prior` | `{ prior, items }`, prior default 1 (Req 11.5–11.7) | 2026-11-02 |
| Q11 | Effect keys vs actions (ADR example had `skip`) | Keys equal the declared action ids exactly (Req 4.3); the ADR example no longer has `skip` | 2026-11-02 |
| Q12 | ADR map example writes `image: "image_small_url"`, the schema had only `{ src, alt }` | Accept both; the string form means `alt: ""` (Req 7.9). Spec Architect alignment with the ADR example, additive | 2026-11-02 |

## Open questions (non-blocking)

Both are open in ADR 0002 itself. The contract already supports every answer, so neither blocks implementation.

| # | Question | Default in the contract |
|---|---|---|
| Q8 | Third or fourth action direction in the MVP? | Schema allows 2–4 actions; the apps use 2 |
| Q9 | Hotlink or self-host images? | `image.src` is any string, so both work; the curator decides per licence; `glyph` covers the emoji fallback |

## Amendment 2026-11-02

Raised by the swiper-data draft (its D2, D4, D5, D6), approved by the Producer on 2026-11-02. Additive: no field is added, removed or retyped, so `SCHEMA_VERSION` stays `0.1.0` (nothing is released yet). Groups 1–2 of the tasks are unchanged; the work lands in groups 3 and 5.

| # | Change | Requirement | Task |
|---|---|---|---|
| D2 | Export `stringifyCanonical(value)`; `stringifyDeck` is defined through it; swiper-data uses it for the report and dedupe keys | 13.4, 13.5 | 3.5, 3.7, 5.5 |
| D4 | `DeckConfigSchema` cross-field codes `records-at-format` and `catalog-balance-by-expected`, so the app-definition hook catches them before a build | 7.10, 7.11 | 3.6, 3.7 |
| D5 | Requirement 7.8 names `catalog.input` (its own `Input`) and the optional `size` / `seed` of `catalog.select`, matching this design | 7.8 | 3.1 |
| D6 | `arbRecordFor(config, { section? })` in `@swiperkit/schema/testing`: records over the config's own read paths | 16.1, 16.2 | 5.6, 5.7 |


## Amendment 2026-11-03: generic trait sources (ADR 0002 stage 1)

Evidence: two preference briefs stopped with `core-gap` (`docs/demo/generator-tests.md`, `generator-runs/c01.md`, `c03.md`) because a trait could read one field and only rise with it. Shape approved by the Producer.

| # | Change | Requirement | Task |
|---|---|---|---|
| T1 | `scale: [from, to]` with `from > to` allowed; `from == to` is `bad-scale` | 7.12, 7.13 | 6.1, 6.2 |
| T2 | `{ fields: [a, b], combine: "difference", scale }` | 7.14, 7.15 | 6.1, 6.2 |
| T3 | `{ fields: [a, …], combine: "mean", scale }`, 2 to 8 fields | 7.14, 7.15 | 6.1, 6.2 |
| T4 | Form mixing and unknown keys rejected; `Card`/`Deck` shapes unchanged | 7.16, 7.17 | 6.2, 6.3 |
| T5 | `arbAppConfig` draws the new forms; `arbRecordFor` covers every path in `fields` | 16.1, 16.2 | 6.4 |

Additive for configs: every config that parsed before still parses with the same meaning. `SCHEMA_VERSION` stays `0.1.0` (nothing is released; Producer to confirm). Rejected: an expression language, more operators (`sum`, `min`, `max`, `ratio`), per-field scales, and a `weights` list on `mean`; each can be a later amendment with its own evidence.
