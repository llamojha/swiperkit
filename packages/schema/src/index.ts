// @swiperkit/schema -- application definition schema.
// The full schema is defined by the `swiper-schema` spec in .kiro/specs/.
export { SCHEMA_VERSION, SchemaVersionSchema, isCompatibleVersion } from "./version.js";
export {
  JsonPrimitiveSchema,
  JsonValueSchema,
  FieldPathSchema,
  IdSchema,
  ActionIdSchema,
  TraitIdSchema,
  CardIdSchema,
  FunctionNameSchema,
} from "./primitives.js";
export type {
  JsonPrimitive,
  JsonValue,
  FieldPath,
  ActionId,
  TraitId,
  CardId,
} from "./primitives.js";
export {
  formatPath,
  parseAppConfig,
  parseDeckConfig,
  parseDeck,
  parseSessionSnapshot,
  stringifyDeck,
  checkDeckAgainstConfig,
  collectFunctionRefs,
  defineAppConfig,
  defineDeckConfig,
} from "./api.js";
export { stringifyCanonical } from "./canonical.js";
export type { Issue, ParseResult } from "./api.js";
export { MAX_RULE_DEPTH, RULE_OPERATORS, RuleSchema, ConditionSchema } from "./rule.js";
export type { Rule, Condition } from "./rule.js";
export { ActionSchema, DirectionSchema, RESERVED_KEYS } from "./action.js";
export type { Action, Direction } from "./action.js";
export { EffectSchema, EFFECT_PRIMITIVES } from "./effect.js";
export type { Effect } from "./effect.js";
export {
  ValueSourceSchema,
  TraitSourceSchema,
  InputSchema,
  CardMapSchema,
  CatalogMapSchema,
  SelectSchema,
  DeckConfigSchema,
  deckConfigChecks,
} from "./deck-config.js";
export type {
  ValueSource,
  TraitSource,
  Input,
  CardMap,
  CatalogMap,
  Select,
  DeckConfig,
  DeckConfigInput,
} from "./deck-config.js";
export { CardSchema, CatalogItemSchema, DeckSchema } from "./card.js";
export type { Card, CatalogItem, Deck } from "./card.js";
export {
  TraitDefSchema,
  TraitsSchema,
  ExpectedRuleSchema,
  ExpectedSchema,
  FeedbackSchema,
  OrderSchema,
  ResultStrategySchema,
  ThemeRefSchema,
  AppConfigSchema,
  crossFieldChecks,
  applyModeDefaults,
} from "./app-config.js";
export type {
  TraitDef,
  Traits,
  Expected,
  FeedbackConfig,
  OrderConfig,
  ResultStrategyConfig,
  ThemeRef,
  AppConfig,
  AppConfigInput,
  ClassificationConfig,
  PreferenceConfig,
  MetersModeConfig,
} from "./app-config.js";
export { MeterIdSchema, MeterDefSchema, MeterAmountSchema, EndSideSchema, MetersSchema } from "./meters.js";
export type { MeterDef, EndSide, MetersConfig } from "./meters.js";
export {
  OutcomeSchema,
  SessionStateSchema,
  SessionSnapshotSchema,
} from "./session.js";
export type { Outcome, SessionState, SessionSnapshot } from "./session.js";
