// fast-check arbitraries for schema-valid values. Dev only: exported as `@swiperkit/schema/testing`
// and never re-exported from the package index.
import fc from "fast-check";
import { AppConfigSchema } from "./app-config.js";
import type { AppConfig, AppConfigInput } from "./app-config.js";
import type { Card, CatalogItem, Deck } from "./card.js";
import type { CardMap, CatalogMap, TraitSource, ValueSource } from "./deck-config.js";
import type { Condition, Rule } from "./rule.js";
import { MAX_RULE_DEPTH } from "./rule.js";
import type { JsonPrimitive } from "./primitives.js";
import { SCHEMA_VERSION } from "./version.js";

/** Field paths shared by `arbRule` and `arbRecord`, so generated rules often hit generated records. */
export const FIELD_POOL = ["a", "b", "c", "d", "meta.x", "meta.y", "deep.n.z", "list.0"] as const;

const SMALL_STRINGS = ["x", "y", "z", "", "alpha", "beta"] as const;

const arbSmallString = fc.constantFrom(...SMALL_STRINGS);
const arbSmallNumber = fc.integer({ min: -5, max: 5 });

const arbPrimitive: fc.Arbitrary<JsonPrimitive> = fc.oneof(
  arbSmallString,
  arbSmallNumber,
  fc.boolean(),
  fc.constant(null),
);

const arbField = fc.constantFrom(...FIELD_POOL);

const arbCondition: fc.Arbitrary<Condition> = fc.oneof(
  fc.record({ field: arbField, eq: arbPrimitive }),
  fc.record({ field: arbField, in: fc.array(arbPrimitive, { minLength: 1, maxLength: 4 }) }),
  fc.record({ field: arbField, lt: arbSmallNumber }),
  fc.record({ field: arbField, gt: arbSmallNumber }),
  fc
    .record({ field: arbField, a: arbSmallNumber, b: arbSmallNumber })
    .map(({ field, a, b }) => ({ field, between: [Math.min(a, b), Math.max(a, b)] as [number, number] })),
  fc.record({ field: arbField, exists: fc.boolean() }),
  fc.record({ field: arbField, contains: arbPrimitive }),
);

/**
 * A schema-valid rule. `maxDepth` counts the condition as depth 1 and is clamped to
 * `[1, MAX_RULE_DEPTH]`; the default is 4.
 */
export function arbRule(options: { maxDepth?: number } = {}): fc.Arbitrary<Rule> {
  const maxDepth = Math.min(Math.max(Math.trunc(options.maxDepth ?? 4), 1), MAX_RULE_DEPTH);
  const build = (depth: number): fc.Arbitrary<Rule> => {
    if (depth >= maxDepth) return arbCondition;
    const child = build(depth + 1);
    return fc.oneof(
      { weight: 3, arbitrary: arbCondition },
      { weight: 1, arbitrary: fc.array(child, { maxLength: 4 }).map((all): Rule => ({ all })) },
      { weight: 1, arbitrary: fc.array(child, { maxLength: 4 }).map((any): Rule => ({ any })) },
      { weight: 1, arbitrary: child.map((not): Rule => ({ not })) },
    );
  };
  return build(1);
}

type RecordValue = JsonPrimitive | string[];
const arbRecordValue: fc.Arbitrary<RecordValue> = fc.oneof(
  arbPrimitive,
  fc.array(arbSmallString, { maxLength: 3 }),
);

/** A plain JSON object whose optional keys line up with `FIELD_POOL`. */
export function arbRecord(): fc.Arbitrary<Record<string, unknown>> {
  const opt = <T>(arb: fc.Arbitrary<T>) => fc.option(arb, { nil: undefined });
  return fc
    .record({
      a: opt(arbRecordValue),
      b: opt(arbRecordValue),
      c: opt(arbRecordValue),
      d: opt(arbRecordValue),
      meta: opt(fc.record({ x: opt(arbRecordValue), y: opt(arbRecordValue) })),
      deep: opt(fc.record({ n: opt(fc.record({ z: opt(arbRecordValue) })) })),
      list: opt(fc.array(arbRecordValue, { maxLength: 3 })),
    })
    .map((r) => JSON.parse(JSON.stringify(r)) as Record<string, unknown>); // drop undefined keys
}

// ---------------------------------------------------------------------------------------------
// App configs, decks and action sequences (group 5)
// ---------------------------------------------------------------------------------------------

type Mode = AppConfig["mode"];
type Json = Record<string, unknown>;

const ACTION_POOL = [
  { id: "yes", label: "Yes", direction: "right", key: "ArrowRight" },
  { id: "no", label: "No", direction: "left", key: "ArrowLeft" },
  { id: "maybe", label: "Maybe", direction: "up", key: "ArrowUp" },
  { id: "skip", label: "Skip", direction: "down", key: "ArrowDown" },
] as const;
const TRAIT_POOL = ["alpha", "beta", "gamma", "delta"] as const;
const CATEGORIES = ["red", "green", "blue"] as const;
const RAW_FIELDS = ["name", "code", "desc", "kind", "labels", "answer", "link", "m1", "w1"] as const;

const arbWord = fc.constantFrom("alpha", "beta", "gamma", "delta", "x", "Some words", "Beta two");
const opt = <T>(arb: fc.Arbitrary<T>) => fc.option(arb, { nil: undefined });
const arbFiniteNumber = fc.oneof(
  fc.integer({ min: -1000, max: 1000 }),
  fc.double({ min: -1e6, max: 1e6, noNaN: true }).map((n) => n + 0), // `+ 0` turns -0 into 0
);

/** Object with the `undefined` entries removed. */
function compact<T extends Json>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

function arbValueSource(fields: readonly string[]): fc.Arbitrary<ValueSource> {
  return fc.oneof(
    { weight: 4, arbitrary: fc.constantFrom(...fields) },
    {
      weight: 2,
      arbitrary: fc
        .constantFrom("{name} - {code}", "{name}", "{{literal}} {code}", "{desc} / {kind} / {name}")
        .map((template) => ({ template })),
    },
    { weight: 1, arbitrary: arbPrimitive.map((value) => ({ const: value })) },
  );
}

const arbInput = (name: string): fc.Arbitrary<Json> =>
  fc.constantFrom("json", "jsonl", "csv").chain((format): fc.Arbitrary<Json> =>
    format === "json"
      ? opt(fc.constantFrom("items", "data.rows")).map((recordsAt) =>
          compact({ path: `data/raw/${name}.json`, format, recordsAt }),
        )
      : fc.constant({ path: `data/raw/${name}.${format}`, format }),
  );

const TRAIT_FIELDS = ["w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8", "code"] as const;
const arbScale = fc
  .tuple(fc.integer({ min: -100, max: 100 }), fc.integer({ min: 1, max: 100 }), fc.boolean())
  .map(([from, span, reversed]): [number, number] => (reversed ? [from + span, from] : [from, from + span]));
// All four trait source forms (Req 7.4, 7.12-7.17), including a reversed scale and 2 to 8 fields.
const arbTraitSource = fc.oneof(
  arbScale.chain((scale) =>
    fc.constantFrom("w1", "code").map((field) => ({ field, scale })),
  ),
  arbScale.chain((scale) =>
    fc
      .shuffledSubarray([...TRAIT_FIELDS], { minLength: 2, maxLength: 2 })
      .map((fields) => ({ fields, combine: "difference", scale })),
  ),
  arbScale.chain((scale) =>
    fc
      .shuffledSubarray([...TRAIT_FIELDS], { minLength: 2, maxLength: 8 })
      .map((fields) => ({ fields, combine: "mean", scale })),
  ),
  fc.constantFrom(0, 0.25, 0.5, 1).map((value) => ({ const: value })),
);

function arbTraitSources(ids: readonly string[], nonEmpty: boolean) {
  if (ids.length === 0) return fc.constant<Json | undefined>(undefined);
  return fc
    .shuffledSubarray([...ids], { minLength: nonEmpty ? 1 : 0, maxLength: ids.length })
    .chain((subset) =>
      fc
        .tuple(...subset.map(() => arbTraitSource))
        .map((sources) => Object.fromEntries(subset.map((id, i) => [id, sources[i]])) as Json),
    );
}

function arbDeckConfigInput(mode: Mode, traitIds: readonly string[], withCatalog: boolean, filterShare?: number) {
  const source = opt(fc.constant("link")).chain((url) =>
    fc.constant(compact({ dataset: "alpha", idField: "code", url })),
  );
  const required: ("id" | "title" | "source" | "expected")[] =
    mode === "classification" ? ["id", "title", "source", "expected"] : ["id", "title", "source"];
  const map = fc
    .record(
      {
        id: fc.constant("code"),
        title: arbValueSource(["name"]),
        description: arbValueSource(["desc"]),
        explanation: arbValueSource(["desc"]),
        image: fc.oneof(
          arbValueSource(["link"]),
          fc.record({ src: arbValueSource(["link"]), alt: arbValueSource(["name"]) }),
        ),
        glyph: arbValueSource(["kind"]),
        category: arbValueSource(["kind"]),
        tags: fc.constant("labels"),
        meta: fc.dictionary(fc.constantFrom("m1", "m2"), arbValueSource(["m1"]), { maxKeys: 2 }),
        expected: arbValueSource(["answer"]),
        traits: arbTraitSources(traitIds, false).map((t) => t ?? {}),
        source,
      },
      { requiredKeys: required },
    )
    .map((m) => ({
      ...m,
      traits: traitIds.length === 0 ? undefined : m.traits,
      expected: mode === "classification" ? m.expected : undefined,
    }))
    .map((m) => compact(m as Json));
  const filter =
    filterShare === undefined
      ? opt(arbRule({ maxDepth: 2 }))
      : arbRoll.chain((roll) => (roll < filterShare ? arbRule({ maxDepth: 2 }) : fc.constant(undefined)));
  const select = fc.record(
    {
      filter,
      balanceBy: fc.constantFrom(...(mode === "classification" ? ["category", "expected"] : ["category"])),
      size: fc.integer({ min: 1, max: 50 }),
      seed: fc.integer({ min: 0, max: 0xffffffff }),
      dedupeBy: fc.constant("title"),
    },
    { requiredKeys: ["size", "seed"] },
  );
  const catalog = fc.record({
    input: arbInput("catalog"),
    map: arbTraitSources(traitIds, true).map((traits) => ({
      id: "code",
      title: "name",
      traits,
      source: { dataset: "alpha", idField: "code" },
    })),
    select: opt(
      fc.record(
        {
          filter: filterShare === undefined ? arbRule({ maxDepth: 2 }) : filter,
          size: fc.integer({ min: 1, max: 50 }),
          seed: fc.nat(),
        },
        { requiredKeys: [] },
      ).map((select) => compact(select as Json)),
    ),
  });
  return fc
    .record({
      id: fc.constant("alpha-deck"),
      input: arbInput("items"),
      map,
      select,
      catalog: withCatalog ? catalog : fc.constant(undefined),
    })
    .map((c) => {
      const out = compact(c as Json);
      if (out["catalog"] !== undefined) out["catalog"] = compact(out["catalog"] as Json);
      return out;
    });
}

// Effects: classification lists avoid `traits` (no declared-trait requirement); preference lists
// draw coefficients so the sum stays inside [-1, 1] (at most three terms of |c| <= 0.3, or one term).
const arbCoefficients: fc.Arbitrary<number[]> = fc.oneof(
  fc.integer({ min: -10, max: 10 }).map((n) => [n / 10]),
  fc.array(fc.integer({ min: -3, max: 3 }).map((n) => n / 10), { maxLength: 3 }),
);

const arbPlainEffect = fc.oneof(
  fc.integer({ min: -3, max: 3 }).map((score) => ({ score })),
  fc.constantFrom("increment", "reset").map((streak) => ({ streak })),
  fc.constant({ review: true as const }),
  fc.constantFrom("seen", "liked").map((flag) => ({ flag })),
);

const arbClassificationEffects = fc
  .tuple(fc.array(arbPlainEffect, { maxLength: 3 }), fc.array(arbPlainEffect, { maxLength: 3 }))
  .map(([onCorrect, onWrong]) => ({ onCorrect, onWrong }));

function arbPreferenceEffects(actionIds: readonly string[]) {
  const list = fc
    .tuple(arbCoefficients, fc.array(arbPlainEffect, { maxLength: 2 }))
    .map(([coefs, rest]) => [...coefs.map((traits) => ({ traits })), ...rest]);
  return fc
    .tuple(...actionIds.map(() => list))
    .map((lists) => Object.fromEntries(actionIds.map((id, i) => [id, lists[i]])) as Json);
}

function arbTraitProfile(traitIds: readonly string[]) {
  const blendKeys: string[] = [];
  traitIds.forEach((a, i) => traitIds.slice(i + 1).forEach((b) => blendKeys.push(`${a}+${b}`)));
  return fc.record(
    {
      strategy: fc.constant("trait-profile"),
      archetypes: fc.constant(Object.fromEntries(traitIds.map((t) => [t, `${t} type`]))),
      blends: blendKeys.length === 0
        ? fc.constant({})
        : fc
            .shuffledSubarray(blendKeys, { maxLength: Math.min(3, blendKeys.length) })
            .map((keys) => Object.fromEntries(keys.map((k) => [k, `${k} mix`]))),
      blendGap: fc.constantFrom(0, 0.1, 0.5, 1),
      fallback: fc.constant("Balanced"),
    },
    { requiredKeys: ["strategy", "archetypes", "fallback"] },
  );
}

const arbOrder = (adaptive: boolean) =>
  fc.oneof(
    fc.constant({ strategy: "sequential" }),
    opt(fc.nat({ max: 0xffffffff })).map((seed) => compact({ strategy: "shuffle", seed })),
    opt(fc.constant("category")).map((by) => compact({ strategy: "balanced", by })),
    ...(adaptive
      ? [opt(fc.nat({ max: 0xffffffff })).map((seed) => compact({ strategy: "adaptive", seed }))]
      : []),
  );

const arbPrior = fc.oneof(
  fc.constant(undefined),
  fc.constant(0),
  fc.double({ min: 0.001, max: 10, noNaN: true }).filter((n) => n > 0 && n <= 10),
);

export interface AppConfigOptions {
  mode?: Mode;
  /**
   * Classification configs that declare `expected.rules`: the share (0-1) that end with a catch-all
   * rule deciding every card. The rest keep narrow rules, so some cards stay undecided and are
   * dropped as `no-rule-matched`. Default 0.5.
   */
  catchAllShare?: number;
  /**
   * Share (0-1) of configs with a `deck.select.filter` (and, with a catalog, a catalog filter).
   * Unset keeps the original draw, where about five in six configs have one.
   */
  filterShare?: number;
}

const DEFAULT_CATCH_ALL_SHARE = 0.5;

/** Uniform in [0, 1): `noBias`, so a `roll < share` test hits `share` and not fast-check's edge values. */
const arbRoll = fc.noBias(fc.integer({ min: 0, max: 999 })).map((n) => n / 1000);

/** Card fields a `deck.map` writes, as paths a rule can read (rules run on the mapped card, ADR 0002). */
function writtenCardFields(map: Json): { scalar: string[]; meta: string[] } {
  const scalar = ["title"];
  for (const key of ["category", "glyph", "description"]) if (map[key] !== undefined) scalar.push(key);
  if (map["tags"] !== undefined) scalar.push("tags.0");
  const meta = Object.keys((map["meta"] as Json | undefined) ?? {}).map((k) => `meta.${k}`);
  return { scalar, meta };
}

/** `expected: { rules }` over fields the map writes; with probability `catchAllShare` a last rule decides every card. */
function arbExpectedRules(deck: { map: Json }, actionIds: readonly string[], catchAllShare: number) {
  const { scalar, meta } = writtenCardFields(deck.map);
  const fields = [...scalar, ...meta];
  const condition: fc.Arbitrary<Json> = fc.oneof(
    fc.record({ field: fc.constantFrom(...fields), exists: fc.boolean() }),
    fc.record({ field: fc.constantFrom(...fields), eq: arbWord }),
    fc.record({ field: fc.constantFrom(...fields), in: fc.array(arbWord, { minLength: 1, maxLength: 3 }) }),
    fc.record({ field: fc.constantFrom(...fields), contains: fc.constantFrom("a", "x", "e") }),
  );
  const rule: fc.Arbitrary<Json> = fc.oneof(
    { weight: 4, arbitrary: condition },
    { weight: 1, arbitrary: condition.map((not) => ({ not })) },
    { weight: 1, arbitrary: fc.array(condition, { minLength: 1, maxLength: 2 }).map((any) => ({ any })) },
    { weight: 1, arbitrary: fc.array(condition, { minLength: 1, maxLength: 2 }).map((all) => ({ all })) },
  );
  const action = fc.constantFrom(...actionIds);
  return fc
    .tuple(
      fc.array(fc.record({ when: rule, action }), { minLength: 1, maxLength: 4 }),
      arbRoll,
      action,
    )
    .map(([rules, roll, last]) => ({
      // A card always has a title, so `title exists` decides every card.
      rules: roll < catchAllShare ? [...rules, { when: { field: "title", exists: true }, action: last }] : rules,
      otherwise: "skip-card" as const,
    }));
}

/**
 * Raw (authored-shape) app config input: defaults such as `traits.prior` are left out some of the
 * time. Every value passes `parseAppConfig`. Use `arbAppConfig` for parsed configs.
 */
export function arbAppConfigInput(options: AppConfigOptions = {}): fc.Arbitrary<AppConfigInput> {
  const catchAllShare = Math.min(Math.max(options.catchAllShare ?? DEFAULT_CATCH_ALL_SHARE, 0), 1);
  const modes: Mode[] = options.mode === undefined ? ["classification", "preference"] : [options.mode];
  return fc
    .constantFrom(...modes)
    .chain((mode) =>
      fc
        .tuple(
          fc.shuffledSubarray([...ACTION_POOL], { minLength: 2, maxLength: 4 }),
          fc.shuffledSubarray([...TRAIT_POOL], { minLength: 1, maxLength: 4 }),
          fc.boolean(), // classification only: declare traits?
          fc.boolean(), // preference only: include recommend / catalog
          fc.boolean(), // trait-profile when recommend is on
          fc.boolean(), // classification: category-breakdown
          fc.boolean(), // classification: expected rules instead of from "card"
          arbPrior,
        )
        .chain(([actions, traits, withTraits, wantRecommend, wantProfile, wantBreakdown, useRules, prior]) => {
          const traitIds = mode === "preference" || withTraits ? traits : [];
          const actionIds = actions.map((a) => a.id);
          const withCatalog = mode === "preference" && wantRecommend;
          const deck = arbDeckConfigInput(mode, traitIds, withCatalog, options.filterShare);
          const common = fc.record(
            {
              schemaVersion: fc.constant(SCHEMA_VERSION),
              app: fc.constant({ id: "alpha-app", name: "Alpha App", instruction: "Pick one." }),
              mode: fc.constant(mode),
              deck,
              actions: fc.constant(actions.map((a) => ({ ...a }))),
              feedback: fc.record({ timing: fc.constantFrom("pause", "inline", "end", "none") }),
              order: arbOrder(traitIds.length > 0),
              theme: fc.constant({ id: "alpha-theme" }),
            },
            { requiredKeys: ["schemaVersion", "app", "mode", "deck", "actions", "order", "theme"] },
          );
          const traitsBlock = {
            ...(prior === undefined ? {} : { prior }),
            items: traitIds.map((id) => ({ id, label: `Trait ${id}` })),
          };
          if (mode === "classification") {
            return fc
              .tuple(
                common.chain((c) =>
                  (useRules
                    ? arbExpectedRules(c.deck as unknown as { map: Json }, actionIds, catchAllShare)
                    : fc.constant({ from: "card" as const })
                  ).map((exp) => [c, exp] as const),
                ),
                arbClassificationEffects,
              )
              .map(([[c, exp], effects]) => {
                const tallied = wantBreakdown
                  ? { onCorrect: [...effects.onCorrect, { tally: "category" }], onWrong: effects.onWrong }
                  : effects;
                const result: Json[] = [{ strategy: "score-summary" }];
                if (wantBreakdown) result.push({ strategy: "category-breakdown", by: "category" });
                return {
                  ...c,
                  ...(traitIds.length > 0 ? { traits: traitsBlock } : {}),
                  expected: exp,
                  effects: tallied,
                  result,
                } as unknown as AppConfigInput;
              });
          }
          return fc.tuple(common, arbPreferenceEffects(actionIds), arbTraitProfile(traitIds)).map(
            ([c, effects, profile]) => {
              const result: Json[] = [];
              if (!withCatalog || wantProfile) result.push(profile);
              if (withCatalog) result.push({ strategy: "recommend", topN: 3 });
              return { ...c, traits: traitsBlock, effects, result } as unknown as AppConfigInput;
            },
          );
        }),
    );
}

/** A parsed (defaults applied) app config. Both modes unless `mode` is given. */
export function arbAppConfig(options: AppConfigOptions = {}): fc.Arbitrary<AppConfig> {
  return arbAppConfigInput(options).map((input) => AppConfigSchema.parse(input));
}

const arbWeight = fc.constantFrom(0, 0.25, 0.5, 0.75, 1);

function arbWeights(ids: readonly string[], nonEmpty: boolean): fc.Arbitrary<Record<string, number>> {
  if (ids.length === 0) return fc.constant({});
  return fc
    .shuffledSubarray([...ids], { minLength: nonEmpty ? 1 : 0, maxLength: ids.length })
    .chain((subset) =>
      fc
        .tuple(...subset.map(() => arbWeight))
        .map((ws) => Object.fromEntries(subset.map((id, i) => [id, ws[i] as number]))),
    );
}

/**
 * Decks that satisfy `checkDeckAgainstConfig(deck, config)`: 1-50 cards by default, unique ids,
 * `expected` always playable, catalog items whenever the config has a `recommend` result.
 */
export function arbDeckFor(
  config: AppConfig,
  options: { min?: number; max?: number } = {},
): fc.Arbitrary<Deck> {
  const min = Math.max(options.min ?? 1, 0);
  const max = Math.min(Math.max(options.max ?? 50, min), 1000);
  const actionIds = config.actions.map((a) => a.id);
  const traitIds = (config.traits?.items ?? []).map((t) => t.id);
  const classification = config.mode === "classification";
  const sourceFor = (id: string) =>
    opt(fc.constant("https://example.test/item")).map((url) => compact({ dataset: "alpha", id, url }));

  const arbCard = (index: number): fc.Arbitrary<Card> => {
    const id = `card-${index}`;
    return fc
      .record(
        {
          title: arbWord,
          description: arbWord,
          explanation: arbWord,
          image: fc.record({ src: fc.constant("img/a.png"), alt: fc.constantFrom("", "A picture") }),
          glyph: fc.constantFrom("*", "A"),
          category: fc.constantFrom(...CATEGORIES),
          tags: fc.array(arbWord, { maxLength: 3 }),
          traits: arbWeights(traitIds, false),
          meta: fc.dictionary(fc.constantFrom("m1", "m2"), arbPrimitive, { maxKeys: 2 }),
          subset: fc.shuffledSubarray([...actionIds], { minLength: 1, maxLength: actionIds.length }),
          pick: fc.nat(),
          source: sourceFor(id),
        },
        { requiredKeys: ["title", "tags", "traits", "meta", "pick", "source"] },
      )
      .map(({ subset, pick, ...rest }) => {
        const actions = subset === undefined || subset.length === actionIds.length ? undefined : subset;
        const available = actions ?? actionIds;
        const expected = classification ? available[pick % available.length] : undefined;
        return compact({ id, ...rest, expected, actions }) as unknown as Card;
      });
  };

  const arbItem = (index: number): fc.Arbitrary<CatalogItem> =>
    fc
      .record(
        {
          title: arbWord,
          description: arbWord,
          image: fc.record({ src: fc.constant("img/b.png"), alt: fc.constant("") }),
          traits: arbWeights(traitIds, true),
          source: sourceFor(`item-${index}`),
        },
        { requiredKeys: ["title", "traits", "source"] },
      )
      .map((rest) => ({ id: `item-${index}`, ...rest }) as unknown as CatalogItem);

  const recommend = config.result.some((r) => r.strategy === "recommend");
  const catalogRange =
    traitIds.length === 0 || config.deck.catalog === undefined
      ? { min: 0, max: 0 }
      : { min: recommend ? 1 : 0, max: 10 };

  return fc
    .tuple(
      fc.integer({ min, max }),
      fc.integer({ min: catalogRange.min, max: catalogRange.max }),
      opt(fc.record({ seed: fc.integer(), size: fc.integer() })),
    )
    .chain(([cardCount, itemCount, build]) =>
      fc
        .tuple(
          fc.tuple(...Array.from({ length: cardCount }, (_, i) => arbCard(i))),
          fc.tuple(...Array.from({ length: itemCount }, (_, i) => arbItem(i))),
        )
        .map(([cards, items]) =>
          compact({
            schemaVersion: SCHEMA_VERSION,
            id: config.deck.id,
            cards,
            catalog: config.deck.catalog === undefined ? undefined : items,
            build,
          }) as unknown as Deck,
        ),
    );
}

const UNKNOWN_ACTION_IDS = ["nope", "", "UPPER", "yes ", "__proto__", "constructor", "x".repeat(40)];

/**
 * Action id sequences for engine property tests. Mostly declared ids, some unknown ones, and up to
 * eight steps more than the deck has cards, so actions after completion occur. Items are action ids.
 */
export function arbActionSequence(config: AppConfig, deck: Deck): fc.Arbitrary<string[]> {
  const declared = config.actions.map((a) => a.id);
  return fc.array(
    fc.oneof(
      { weight: 8, arbitrary: fc.constantFrom(...declared) },
      { weight: 1, arbitrary: fc.constantFrom(...UNKNOWN_ACTION_IDS) },
    ),
    { maxLength: deck.cards.length + 8 },
  );
}

// ---------------------------------------------------------------------------------------------
// Config-aware raw records (amendment D6, Req 16)
// ---------------------------------------------------------------------------------------------

function sourcePaths(source: ValueSource | undefined, into: Set<string>): void {
  if (source === undefined) return;
  if (typeof source === "string") {
    into.add(source);
  } else if ("template" in source) {
    const literal = source.template.replaceAll("{{", "").replaceAll("}}", "");
    for (const m of literal.matchAll(/\{([^{}]+)\}/g)) into.add(m[1] as string);
  }
}

function traitSourcePaths(t: TraitSource, into: Set<string>): void {
  if ("field" in t) into.add(t.field);
  else if ("fields" in t) for (const f of t.fields) into.add(f);
}

function ruleFields(rule: Rule, into: Set<string>): void {
  if ("field" in rule) into.add(rule.field);
  else if ("all" in rule) rule.all.forEach((r) => ruleFields(r, into));
  else if ("any" in rule) rule.any.forEach((r) => ruleFields(r, into));
  else ruleFields(rule.not, into);
}

/**
 * The raw-record field paths a config section reads: map value sources and template placeholders,
 * trait sources, `source.idField`, `source.url` and `select.filter` conditions.
 */
export function recordReadPaths(config: AppConfig, section: "deck" | "catalog" = "deck"): string[] {
  const paths = new Set<string>();
  const map: CardMap | CatalogMap | undefined =
    section === "deck" ? config.deck.map : config.deck.catalog?.map;
  if (map === undefined) return [];
  const loose = map as Partial<CardMap>;
  paths.add(map.id);
  paths.add(map.source.idField);
  sourcePaths(map.source.url, paths);
  sourcePaths(map.title, paths);
  for (const key of ["description", "explanation", "glyph", "category", "expected"] as const) {
    sourcePaths(loose[key], paths);
  }
  const image = map.image;
  if (image !== undefined) {
    if (typeof image === "object" && "src" in image) {
      sourcePaths(image.src, paths);
      sourcePaths(image.alt, paths);
    } else {
      sourcePaths(image, paths);
    }
  }
  if (loose.tags !== undefined) paths.add(loose.tags);
  for (const v of Object.values(loose.meta ?? {})) sourcePaths(v, paths);
  for (const t of Object.values(map.traits ?? {})) traitSourcePaths(t, paths);
  const filter = section === "deck" ? config.deck.select.filter : config.deck.catalog?.select?.filter;
  if (filter !== undefined) ruleFields(filter, paths);
  return [...paths].sort();
}

function setPath(target: Json, path: string, value: unknown): void {
  const parts = path.split(".");
  let node = target;
  for (const part of parts.slice(0, -1)) {
    const next = node[part];
    if (next === undefined) {
      const created: Json = {};
      node[part] = created;
      node = created;
    } else if (typeof next === "object" && next !== null && !Array.isArray(next)) {
      node = next as Json;
    } else {
      return; // a shorter path already holds a scalar here: it wins
    }
  }
  const last = parts[parts.length - 1] as string;
  if (!(last in node)) node[last] = value;
}

const arbRawValue: fc.Arbitrary<unknown> = fc.oneof(
  fc.constantFrom("", "   ", "\t"), // blank strings
  fc.constantFrom("alpha", "beta", "x", "Some words"), // non-empty strings
  arbFiniteNumber,
  fc.boolean(),
  fc.constant(null),
  fc.array(fc.constantFrom("alpha", "beta", "x"), { maxLength: 3 }),
);

/**
 * Raw input records over the field paths `config` reads in `section` (default `"deck"`).
 * Each path is independently present or absent; present values are blank or non-empty strings,
 * finite numbers, booleans, `null` or string arrays. Result objects are plain JSON.
 *
 * `usableShare` (0-1, default 0.5) is the share of records that also carry a usable id (a
 * non-blank string, the same on `map.id` and `source.idField`) and every field the title reads, so
 * most of them survive mapping. Ids are drawn from 10^6 values and titles from a word plus a number,
 * so collisions are rare. Those records also get a number 0-10 in each trait source field and, when
 * the config reads `expected` from the card, a declared action id there. `usableShare: 0` leaves
 * records as drawn.
 */
export function arbRecordFor(
  config: AppConfig,
  options: { section?: "deck" | "catalog"; usableShare?: number } = {},
): fc.Arbitrary<Record<string, unknown>> {
  const section = options.section ?? "deck";
  const share = Math.min(Math.max(options.usableShare ?? DEFAULT_USABLE_SHARE, 0), 1);
  const paths = recordReadPaths(config, section);
  if (paths.length === 0) return fc.constant({});
  const map: CardMap | CatalogMap | undefined = section === "deck" ? config.deck.map : config.deck.catalog?.map;
  const idPaths = map === undefined ? [] : [...new Set([map.id, map.source.idField])];
  const titlePaths = new Set<string>();
  if (map !== undefined) sourcePaths(map.title, titlePaths);
  const traitPathSet = new Set<string>();
  for (const t of Object.values(map?.traits ?? {})) traitSourcePaths(t, traitPathSet);
  const traitPaths = [...traitPathSet];
  // `expected: { from: "card" }` reads the answer straight from the record, so it must be an action id.
  const expectedPath =
    section === "deck" && config.mode === "classification" && "from" in config.expected
      ? (config.deck.map as Partial<CardMap>).expected
      : undefined;
  const actionIds = config.actions.map((a) => a.id);
  return fc
    .tuple(
      fc.tuple(...paths.map(() => opt(arbRawValue))),
      arbRoll,
      fc.nat({ max: 999_999 }),
      arbWord,
      fc.nat({ max: 999 }),
      fc.nat({ max: 10 }),
    )
    .map(([values, roll, idNumber, word, titleNumber, level]) => {
      const record: Json = {};
      paths.forEach((path, i) => {
        const v = values[i];
        if (v !== undefined) setPath(record, path, v);
      });
      if (roll < share) {
        for (const path of titlePaths) forcePath(record, path, `${word} ${titleNumber}`);
        for (const path of traitPaths) forcePath(record, path, level);
        if (typeof expectedPath === "string") forcePath(record, expectedPath, actionIds[titleNumber % actionIds.length]);
        for (const path of idPaths) forcePath(record, path, `r${idNumber}`); // last: a title may read the id field
      }
      return record;
    });
}

const DEFAULT_USABLE_SHARE = 0.5;

/** Overwrite a top-level path; dotted paths are set only where no scalar blocks them, then forced. */
function forcePath(target: Json, path: string, value: unknown): void {
  const parts = path.split(".");
  let node = target;
  for (const part of parts.slice(0, -1)) {
    const next = node[part];
    if (typeof next === "object" && next !== null && !Array.isArray(next)) {
      node = next as Json;
    } else {
      const created: Json = {};
      node[part] = created;
      node = created;
    }
  }
  node[parts[parts.length - 1] as string] = value;
}

// ---------------------------------------------------------------------------------------------
// Meters mode (meters-mode spec, task 1.4). `arbAppConfigInput` keeps its two default modes.
// ---------------------------------------------------------------------------------------------

export interface MetersConfigOptions {
  /** Most bars to declare (1 to 24). Default 6. */
  maxMeters?: number;
  /** `true`: always an `endWhen`; `false`: never; unset: either. */
  endWhen?: boolean;
}

const METER_POOL = Array.from({ length: 24 }, (_, i) => `bar${i + 1}`);

type MeterShape = { id: string; label: string; min: number; max: number; start: number };

const arbMeter = (id: string): fc.Arbitrary<MeterShape> =>
  fc
    .tuple(fc.integer({ min: -20, max: 20 }), fc.integer({ min: 1, max: 100 }), fc.double({ min: 0, max: 1, noNaN: true }), fc.nat(9))
    .map(([min, span, ratio, edge]) => {
      const max = min + span;
      // one start in five sits on a limit, so end-on-start rules and clamping both get drawn
      const start = edge === 0 ? min : edge === 1 ? max : Math.min(max, min + Math.floor(ratio * span));
      return { id, label: `Bar ${id}`, min, max, start };
    });

/** A parsed meters-mode app config: 1 to `maxMeters` bars, optional `endWhen`, no custom functions. */
export function arbMetersConfig(options: MetersConfigOptions = {}): fc.Arbitrary<AppConfig> {
  const maxMeters = Math.min(Math.max(options.maxMeters ?? 6, 1), 24);
  return fc
    .tuple(
      fc.shuffledSubarray([...ACTION_POOL], { minLength: 2, maxLength: 4 }),
      fc.integer({ min: 1, max: maxMeters }).chain((n) => fc.tuple(...METER_POOL.slice(0, n).map(arbMeter))),
      fc.constantFrom("pause", "inline", "end", "none"),
      fc.constantFrom<"sequential" | "shuffle" | "balanced">("sequential", "shuffle", "balanced"),
      fc.nat(1), // 1: add a non-trait effect
    )
    .chain(([actions, meters, timing, order, withEffects]) => {
      const sideFor = (m: MeterShape): fc.Arbitrary<"min" | "max" | "both"> =>
        m.start === m.min ? fc.constant("max") : m.start === m.max ? fc.constant("min") : fc.constantFrom("min", "max", "both");
      const arbEnd =
        options.endWhen === false
          ? fc.constant(undefined)
          : fc
              .shuffledSubarray(meters, { minLength: options.endWhen === true ? 1 : 0, maxLength: meters.length })
              .chain((subset) =>
                subset.length === 0
                  ? fc.constant(undefined)
                  : fc.tuple(...subset.map(sideFor)).map((sides) => ({
                      at: Object.fromEntries(subset.map((m, i) => [m.id, sides[i] as string])),
                    })),
              );
      return arbEnd.map((endWhen) => {
        const actionIds = actions.map((a) => a.id);
        const result: Json[] = [{ strategy: "meter-summary" }];
        const input = {
          schemaVersion: SCHEMA_VERSION,
          app: { id: "alpha-app", name: "Alpha App", instruction: "Pick one." },
          mode: "meters",
          deck: {
            id: "alpha-deck",
            input: { path: "data/raw/items.json", format: "json" },
            map: {
              id: "code",
              title: "name",
              explanation: "note",
              meters: Object.fromEntries(
                actionIds.map((a) => [a, Object.fromEntries(meters.map((m) => [m.id, `${a}_${m.id}`]))]),
              ),
              source: { dataset: "alpha", idField: "code" },
            },
            select: { size: 10, seed: 1 },
          },
          actions: actions.map((a) => ({ ...a })),
          feedback: { timing },
          meters: {
            items: meters.map((m) => ({ id: m.id, label: m.label, min: m.min, max: m.max, start: m.start })),
            ...(endWhen === undefined ? {} : { endWhen }),
          },
          order: { strategy: order },
          result,
          ...(withEffects === 1 ? { effects: { [actionIds[0] as string]: [{ score: 1 }] } } : {}),
          theme: { id: "alpha-theme" },
        };
        return AppConfigSchema.parse(input);
      });
    });
}

/**
 * Decks that satisfy `checkDeckAgainstConfig(deck, config)` for a meters config: every available
 * action names every bar with a whole amount inside the bar's range.
 */
export function arbMetersDeck(
  config: AppConfig,
  options: { min?: number; max?: number } = {},
): fc.Arbitrary<Deck> {
  if (config.mode !== "meters") throw new Error("arbMetersDeck needs a meters config");
  const meters = config.meters.items;
  const actionIds = config.actions.map((a) => a.id);
  const min = Math.max(options.min ?? 1, 0);
  const max = Math.min(Math.max(options.max ?? 30, min), 1000);
  const arbAmount = (m: MeterShape | (typeof meters)[number]) =>
    fc.oneof(
      { weight: 6, arbitrary: fc.integer({ min: -(m.max - m.min), max: m.max - m.min }) },
      { weight: 1, arbitrary: fc.constant(0) },
      { weight: 1, arbitrary: fc.constantFrom(-(m.max - m.min), m.max - m.min) },
    );
  const arbRow = fc.tuple(...meters.map(arbAmount)).map((v) => Object.fromEntries(meters.map((m, i) => [m.id, v[i] as number])));
  const arbCard = (index: number): fc.Arbitrary<Card> =>
    fc
      .record(
        {
          rows: fc.tuple(...actionIds.map(() => arbRow)),
          explanation: arbWord,
          subset: fc.shuffledSubarray([...actionIds], { minLength: 1, maxLength: actionIds.length }),
        },
        { requiredKeys: ["rows", "subset"] },
      )
      .map(({ rows, explanation, subset }) => {
        return compact({
          id: `card-${index}`,
          title: `Card ${index}`,
          explanation,
          meters: Object.fromEntries(actionIds.map((a, i) => [a, rows[i]])),
          actions: subset.length === actionIds.length ? undefined : subset,
          source: { dataset: "alpha", id: `card-${index}` },
          tags: [],
          traits: {},
          meta: {},
        }) as unknown as Card;
      });
  return fc
    .integer({ min, max })
    .chain((n) => fc.tuple(...Array.from({ length: n }, (_, i) => arbCard(i))))
    .map((cards) => ({ schemaVersion: SCHEMA_VERSION, id: config.deck.id, cards }) as unknown as Deck);
}
