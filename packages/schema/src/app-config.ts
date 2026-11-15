import { z } from "zod";
import { ActionSchema, RESERVED_KEYS } from "./action.js";
import { DeckConfigSchema } from "./deck-config.js";
import { EffectSchema } from "./effect.js";
import {
  ActionIdSchema,
  FieldPathSchema,
  FunctionNameSchema,
  IdSchema,
  JsonValueSchema,
  TraitIdSchema,
  addCustomIssue,
} from "./primitives.js";
import { MetersSchema } from "./meters.js";
import { RuleSchema } from "./rule.js";
import { SchemaVersionSchema } from "./version.js";

const SeedSchema = z.number().int().min(0).max(0xffffffff);
const Label = z.string().min(1).max(60);

export const TraitDefSchema = z.strictObject({
  id: TraitIdSchema,
  label: z.string().min(1).max(40),
  description: z.string().max(200).optional(),
});

// prior: neutral pseudo-exposure in the trait score (ADR 0002 normalisation, swiper-core Req 10).
// z.number() already rejects NaN and +-Infinity in Zod 4; the explicit check keeps that a
// tested guarantee (Req 11.6, 11.7).
const PriorSchema = z.number().min(0).refine(Number.isFinite).default(1);

const traitsSchema = (min: 0 | 1) =>
  z.strictObject({ prior: PriorSchema, items: z.array(TraitDefSchema).min(min).max(24) });

export const TraitsSchema = traitsSchema(1);

export const ExpectedRuleSchema = z.strictObject({ when: RuleSchema, action: ActionIdSchema });

export const ExpectedSchema = z.union([
  z.strictObject({ from: z.literal("card") }),
  z.strictObject({
    rules: z.array(ExpectedRuleSchema).min(1).max(64),
    otherwise: z.literal("skip-card"),
  }),
]);

export const FeedbackSchema = z.strictObject({
  timing: z.enum(["pause", "inline", "end", "none"]),
});

export const OrderSchema = z.discriminatedUnion("strategy", [
  z.strictObject({ strategy: z.literal("sequential") }),
  z.strictObject({ strategy: z.literal("shuffle"), seed: SeedSchema.optional() }),
  z.strictObject({ strategy: z.literal("balanced"), by: FieldPathSchema.default("category") }),
  z.strictObject({ strategy: z.literal("adaptive"), seed: SeedSchema.optional() }),
  z.strictObject({ strategy: z.literal("custom"), name: FunctionNameSchema }),
]);

export const ResultStrategySchema = z.discriminatedUnion("strategy", [
  z.strictObject({ strategy: z.literal("score-summary") }),
  z.strictObject({
    strategy: z.literal("category-breakdown"),
    by: FieldPathSchema.default("category"),
  }),
  z.strictObject({
    strategy: z.literal("trait-profile"),
    archetypes: z.record(TraitIdSchema, Label), // one per declared trait
    blends: z.record(z.string().regex(/^[a-z][a-z0-9-]*\+[a-z][a-z0-9-]*$/), Label).optional(),
    blendGap: z.number().min(0).max(1).default(0.1),
    fallback: Label, // shown when no trait is above neutral
  }),
  z.strictObject({
    strategy: z.literal("recommend"),
    topN: z.number().int().min(1).max(10).default(3),
  }),
  z.strictObject({ strategy: z.literal("meter-summary") }),
  z.strictObject({ strategy: z.literal("lessons"), limit: z.number().int().min(1).max(8).default(3) }),
  z.strictObject({
    strategy: z.literal("custom"),
    name: FunctionNameSchema,
    args: JsonValueSchema.optional(),
  }),
]);

export const ThemeRefSchema = z.strictObject({
  id: IdSchema,
  variants: z
    .array(z.strictObject({ id: IdSchema, label: z.string().min(1).max(40) }))
    .max(8)
    .optional(),
});

const EffectListSchema = z.array(EffectSchema).max(16);

const Base = {
  schemaVersion: SchemaVersionSchema,
  app: z.strictObject({
    id: IdSchema,
    name: z.string().min(1).max(60),
    instruction: z.string().min(1).max(160),
    description: z.string().max(500).optional(),
  }),
  deck: DeckConfigSchema,
  actions: z.array(ActionSchema).min(2).max(4),
  feedback: FeedbackSchema.optional(), // default by mode, applied in a transform
  order: OrderSchema,
  result: z.array(ResultStrategySchema).min(1).max(4),
  theme: ThemeRefSchema,
  copy: z.record(z.string().regex(/^[a-z][a-zA-Z0-9.-]*$/), z.string().max(300)).optional(),
};

const ClassificationConfigSchema = z.strictObject({
  ...Base,
  mode: z.literal("classification"),
  traits: traitsSchema(0).optional(), // no prior applies when omitted: there are no traits to score
  expected: ExpectedSchema,
  effects: z.strictObject({ onCorrect: EffectListSchema, onWrong: EffectListSchema }),
});

const PreferenceConfigSchema = z.strictObject({
  ...Base,
  mode: z.literal("preference"),
  traits: TraitsSchema,
  effects: z.record(ActionIdSchema, EffectListSchema), // keys == action ids (crossFieldChecks)
});

const MetersConfigSchema = z.strictObject({
  ...Base,
  mode: z.literal("meters"),
  meters: MetersSchema,
  traits: z.never().optional(), // a traits block is rejected here; the key exists so code that reads `config.traits` still types
  // keys must be declared actions; actions may be omitted. Defaults to {} so a parsed config always has a record.
  effects: z.record(ActionIdSchema, EffectListSchema).default({}),
});

const AppConfigShape = z.discriminatedUnion("mode", [
  ClassificationConfigSchema,
  PreferenceConfigSchema,
  MetersConfigSchema,
]);

type ParsedConfig = z.output<typeof AppConfigShape>;

/** Declared trait ids: meters mode has no traits. */
const traitIdsOf = (config: ParsedConfig): string[] => (config.traits?.items ?? []).map((t) => t.id);
type Feedback = z.output<typeof FeedbackSchema>;

// Tolerance for float rounding when summing coefficients (0.1 + 0.2 + 0.7 = 1.0000000000000002).
const SUM_EPSILON = 1e-9;

/** Every effect list of a config with its path. */
function effectLists(config: ParsedConfig): { path: (string | number)[]; list: unknown[] }[] {
  if (config.mode === "classification") {
    return [
      { path: ["effects", "onCorrect"], list: config.effects.onCorrect },
      { path: ["effects", "onWrong"], list: config.effects.onWrong },
    ];
  }
  return Object.entries(config.effects).map(([id, list]) => ({ path: ["effects", id], list }));
}

function checkActions(config: ParsedConfig, ctx: z.RefinementCtx): void {
  const ids = new Set<string>();
  const directions = new Set<string>();
  const keys = new Set<string>();
  const reserved: readonly string[] = RESERVED_KEYS;
  config.actions.forEach((action, i) => {
    if (ids.has(action.id)) {
      addCustomIssue(ctx, "duplicate-action-id", `Duplicate action id "${action.id}".`, [
        "actions",
        i,
        "id",
      ]);
    }
    if (directions.has(action.direction)) {
      addCustomIssue(ctx, "duplicate-direction", `Duplicate direction "${action.direction}".`, [
        "actions",
        i,
        "direction",
      ]);
    }
    if (keys.has(action.key)) {
      addCustomIssue(ctx, "duplicate-key", `Duplicate key "${action.key}".`, ["actions", i, "key"]);
    }
    if (reserved.includes(action.key)) {
      addCustomIssue(
        ctx,
        "reserved-key",
        `Key "${action.key}" is reserved for focus and the feedback "Next" control.`,
        ["actions", i, "key"],
      );
    }
    ids.add(action.id);
    directions.add(action.direction);
    keys.add(action.key);
  });
}

function checkEffects(config: ParsedConfig, ctx: z.RefinementCtx): void {
  if (config.mode === "preference") {
    const declared = new Set(config.actions.map((a) => a.id));
    for (const id of declared) {
      if (!(id in config.effects)) {
        addCustomIssue(ctx, "effects-action-mismatch", `Action "${id}" has no entry in effects.`, [
          "effects",
        ]);
      }
    }
    for (const id of Object.keys(config.effects)) {
      if (!declared.has(id)) {
        addCustomIssue(ctx, "effects-action-mismatch", `Effects name undeclared action "${id}".`, [
          "effects",
          id,
        ]);
      }
    }
  }
  if (config.mode === "meters") {
    const declared = new Set(config.actions.map((a) => a.id));
    for (const [id, list] of Object.entries(config.effects)) {
      if (!declared.has(id)) {
        addCustomIssue(ctx, "effects-action-mismatch", `Effects name undeclared action "${id}".`, [
          "effects",
          id,
        ]);
      }
      list.forEach((effect, i) => {
        if ("traits" in effect) {
          addCustomIssue(ctx, "meters-traits-effect", "A traits effect has no meaning in meters mode.", [
            "effects",
            id,
            i,
          ]);
        }
      });
    }
    return;
  }
  for (const { path, list } of effectLists(config)) {
    let sum = 0;
    for (const effect of list) {
      if (typeof effect === "object" && effect !== null && "traits" in effect) {
        const coefficient: unknown = effect.traits;
        if (typeof coefficient === "number") sum += coefficient;
      }
    }
    if (Math.abs(sum) > 1 + SUM_EPSILON) {
      addCustomIssue(
        ctx,
        "traits-sum-out-of-range",
        `The traits coefficients in this effect list sum to ${sum}; the sum must be within [-1, 1].`,
        path,
      );
    }
  }
}

function checkExpected(config: ParsedConfig, ctx: z.RefinementCtx): void {
  if (config.mode !== "classification") return;
  const expected = config.expected;
  if ("rules" in expected) {
    const declared = new Set(config.actions.map((a) => a.id));
    expected.rules.forEach((rule, i) => {
      if (!declared.has(rule.action)) {
        addCustomIssue(ctx, "unknown-action", `Expected rule names undeclared action "${rule.action}".`, [
          "expected",
          "rules",
          i,
          "action",
        ]);
      }
    });
  } else if (config.deck.map.expected === undefined) {
    addCustomIssue(
      ctx,
      "missing-expected-map",
      'expected: { from: "card" } needs deck.map.expected to be set.',
      ["expected", "from"],
    );
  }
}

function checkDeckLinks(config: ParsedConfig, ctx: z.RefinementCtx): void {
  const declared = new Set(traitIdsOf(config));
  const sections: { path: string[]; traits: Record<string, unknown> | undefined }[] = [
    { path: ["deck", "map", "traits"], traits: config.deck.map.traits },
    { path: ["deck", "catalog", "map", "traits"], traits: config.deck.catalog?.map.traits },
  ];
  for (const { path, traits } of sections) {
    for (const id of Object.keys(traits ?? {})) {
      if (!declared.has(id)) {
        addCustomIssue(ctx, "unknown-trait", `Trait "${id}" is not declared in traits.items.`, [
          ...path,
          id,
        ]);
      }
    }
  }
  if (config.mode !== "classification" && config.deck.select.balanceBy === "expected") {
    addCustomIssue(
      ctx,
      "balance-by-expected",
      'balanceBy "expected" only works in classification mode.',
      ["deck", "select", "balanceBy"],
    );
  }
}

function checkTraits(config: ParsedConfig, ctx: z.RefinementCtx): void {
  const seen = new Set<string>();
  (config.traits?.items ?? []).forEach((trait, i) => {
    if (seen.has(trait.id)) {
      addCustomIssue(ctx, "duplicate-trait", `Duplicate trait id "${trait.id}".`, [
        "traits",
        "items",
        i,
        "id",
      ]);
    }
    seen.add(trait.id);
  });
}

function checkTraitProfile(
  config: ParsedConfig,
  strategy: Extract<ParsedConfig["result"][number], { strategy: "trait-profile" }>,
  index: number,
  ctx: z.RefinementCtx,
): void {
  const order = traitIdsOf(config);
  const declared = new Set(order);
  for (const id of order) {
    if (!(id in strategy.archetypes)) {
      addCustomIssue(ctx, "archetype-coverage", `Trait "${id}" has no archetype name.`, [
        "result",
        index,
        "archetypes",
      ]);
    }
  }
  for (const id of Object.keys(strategy.archetypes)) {
    if (!declared.has(id)) {
      addCustomIssue(ctx, "archetype-coverage", `Archetype "${id}" is not a declared trait.`, [
        "result",
        index,
        "archetypes",
        id,
      ]);
    }
  }
  for (const key of Object.keys(strategy.blends ?? {})) {
    const [a = "", b = ""] = key.split("+");
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia === -1 || ib === -1 || ia >= ib) {
      addCustomIssue(
        ctx,
        "bad-blend-key",
        `Blend "${key}" needs two declared traits, the first declared before the second.`,
        ["result", index, "blends", key],
      );
    }
  }
}

function checkResults(config: ParsedConfig, ctx: z.RefinementCtx): void {
  const seen = new Set<string>();
  config.result.forEach((strategy, i) => {
    const at = ["result", i, "strategy"];
    if (strategy.strategy !== "custom") {
      if (seen.has(strategy.strategy)) {
        addCustomIssue(ctx, "duplicate-strategy", `Result strategy "${strategy.strategy}" repeats.`, at);
      }
      seen.add(strategy.strategy);
    }
    const name = strategy.strategy;
    const classificationOnly = name === "score-summary" || name === "category-breakdown";
    const preferenceOnly = name === "trait-profile" || name === "recommend";
    const metersOnly = name === "meter-summary" || name === "lessons";
    if (
      (classificationOnly && config.mode !== "classification") ||
      (preferenceOnly && config.mode !== "preference") ||
      (metersOnly && config.mode !== "meters")
    ) {
      addCustomIssue(
        ctx,
        "strategy-mode-mismatch",
        `Result strategy "${name}" does not work in ${config.mode} mode.`,
        at,
      );
      return; // the strategy's own checks assume its mode
    }
    if (strategy.strategy === "category-breakdown" && config.mode === "classification") {
      const { onCorrect, onWrong } = config.effects;
      const tallied = [...onCorrect, ...onWrong].some((e) => "tally" in e && e.tally === strategy.by);
      if (!tallied) {
        addCustomIssue(
          ctx,
          "missing-tally",
          `category-breakdown by "${strategy.by}" needs a { tally: "${strategy.by}" } effect.`,
          ["result", i, "by"],
        );
      }
    }
    if (strategy.strategy === "lessons" && config.deck.map.lessons === undefined && config.deck.map.explanation === undefined) {
      addCustomIssue(ctx, "missing-lessons-map", "The lessons result needs deck.map.lessons or deck.map.explanation.", at);
    }
    if (strategy.strategy === "trait-profile") checkTraitProfile(config, strategy, i, ctx);
    if (strategy.strategy === "recommend" && config.deck.catalog === undefined) {
      addCustomIssue(ctx, "missing-catalog-map", "recommend needs deck.catalog to be configured.", at);
    }
  });
}

function checkMeters(config: ParsedConfig, ctx: z.RefinementCtx): void {
  if (config.mode !== "meters") return;
  const seen = new Set<string>();
  config.meters.items.forEach((m, i) => {
    const at = ["meters", "items", i];
    if (seen.has(m.id)) {
      addCustomIssue(ctx, "duplicate-meter", `Duplicate meter id "${m.id}".`, [...at, "id"]);
    }
    seen.add(m.id);
    if (m.min >= m.max) {
      addCustomIssue(ctx, "bad-meter-range", `Meter "${m.id}" needs min below max.`, [...at, "max"]);
    } else if (m.start < m.min || m.start > m.max) {
      addCustomIssue(ctx, "start-out-of-range", `Meter "${m.id}" starts outside [min, max].`, [...at, "start"]);
    }
  });
  const byId = new Map(config.meters.items.map((m) => [m.id, m]));
  for (const [id, side] of Object.entries(config.meters.endWhen?.at ?? {})) {
    const path = ["meters", "endWhen", "at", id];
    const meter = byId.get(id);
    if (meter === undefined) {
      addCustomIssue(ctx, "end-unknown-meter", `endWhen names undeclared meter "${id}".`, path);
    } else if (
      (side !== "max" && meter.start === meter.min) ||
      (side !== "min" && meter.start === meter.max)
    ) {
      addCustomIssue(ctx, "end-start-on-limit", `Meter "${id}" starts on a side that ends the run.`, path);
    }
  }
  if (config.order.strategy === "adaptive") {
    addCustomIssue(ctx, "meters-order-adaptive", "Adaptive order needs traits; use another order in meters mode.", [
      "order",
      "strategy",
    ]);
  }
}

/** The meters map of the deck config against the declared actions and meters (Req 6.2). */
function checkMetersMap(config: ParsedConfig, ctx: z.RefinementCtx): void {
  const map = config.deck.map;
  if (config.mode !== "meters") {
    if (map.meters !== undefined) {
      addCustomIssue(ctx, "meters-map-wrong-mode", "deck.map.meters only works in meters mode.", ["deck", "map", "meters"]);
    }
    if (map.lessons !== undefined) {
      addCustomIssue(ctx, "meters-map-wrong-mode", "deck.map.lessons only works in meters mode.", ["deck", "map", "lessons"]);
    }
    return;
  }
  const actions = config.actions.map((a) => a.id);
  for (const id of Object.keys(map.lessons ?? {})) {
    if (!actions.includes(id)) {
      addCustomIssue(ctx, "unknown-action", `deck.map.lessons names undeclared action "${id}".`, ["deck", "map", "lessons", id]);
    }
  }
  const meters = config.meters.items.map((m) => m.id);
  if (map.meters === undefined) {
    addCustomIssue(ctx, "missing-meters-map", "Meters mode needs deck.map.meters.", ["deck", "map"]);
  } else {
    const base = ["deck", "map", "meters"];
    for (const id of Object.keys(map.meters)) {
      if (!actions.includes(id)) {
        addCustomIssue(ctx, "unknown-action", `deck.map.meters names undeclared action "${id}".`, [...base, id]);
      }
    }
    for (const action of actions) {
      const row = map.meters[action];
      if (row === undefined) {
        addCustomIssue(ctx, "meters-map-incomplete", `deck.map.meters has no entry for action "${action}".`, [...base, action]);
        continue;
      }
      for (const id of Object.keys(row)) {
        if (!meters.includes(id)) {
          addCustomIssue(ctx, "unknown-meter", `deck.map.meters names undeclared meter "${id}".`, [...base, action, id]);
        }
      }
      for (const meter of meters) {
        if (!(meter in row)) {
          addCustomIssue(ctx, "meters-map-incomplete", `deck.map.meters.${action} has no source for meter "${meter}".`, [...base, action, meter]);
        }
      }
    }
  }
}

function checkTheme(config: ParsedConfig, ctx: z.RefinementCtx): void {
  const seen = new Set<string>();
  (config.theme.variants ?? []).forEach((variant, i) => {
    if (seen.has(variant.id)) {
      addCustomIssue(ctx, "duplicate-variant", `Duplicate theme variant "${variant.id}".`, [
        "theme",
        "variants",
        i,
        "id",
      ]);
    }
    seen.add(variant.id);
  });
}

/** Cross-field checks of an app config (Req 3.3, 3.4, 4.3, 4.5, 6.2, 6.3, 7.5, 7.7, 10.2-10.5, 11.2, 11.5). */
export function crossFieldChecks(config: ParsedConfig, ctx: z.RefinementCtx): void {
  checkActions(config, ctx);
  checkEffects(config, ctx);
  checkExpected(config, ctx);
  checkDeckLinks(config, ctx);
  checkTraits(config, ctx);
  checkResults(config, ctx);
  checkMeters(config, ctx);
  checkMetersMap(config, ctx);
  checkTheme(config, ctx);
}

/** Fills `feedback.timing`: `pause` in classification, `inline` in preference and meters (Req 11.1). */
export function applyModeDefaults(config: ParsedConfig) {
  const fallback = (timing: Feedback["timing"]): Feedback => ({ timing });
  if (config.mode === "classification") {
    return { ...config, feedback: config.feedback ?? fallback("pause") };
  }
  return { ...config, feedback: config.feedback ?? fallback("inline") };
}

export const AppConfigSchema = AppConfigShape.superRefine(crossFieldChecks).transform(
  applyModeDefaults,
);

export type TraitDef = z.output<typeof TraitDefSchema>;
export type Traits = z.output<typeof TraitsSchema>;
export type Expected = z.output<typeof ExpectedSchema>;
export type FeedbackConfig = Feedback;
export type OrderConfig = z.output<typeof OrderSchema>;
export type ResultStrategyConfig = z.output<typeof ResultStrategySchema>;
export type ThemeRef = z.output<typeof ThemeRefSchema>;
export type AppConfig = z.output<typeof AppConfigSchema>;
export type AppConfigInput = z.input<typeof AppConfigSchema>;
export type ClassificationConfig = Extract<AppConfig, { mode: "classification" }>;
export type PreferenceConfig = Extract<AppConfig, { mode: "preference" }>;
export type MetersModeConfig = Extract<AppConfig, { mode: "meters" }>;
