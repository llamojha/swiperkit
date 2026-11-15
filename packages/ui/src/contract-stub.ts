/**
 * The one place the UI imports contract types from (and the only file that imports an
 * `@swiperkit/*` package). Everything here is a re-export of the real `@swiperkit/schema` and
 * `@swiperkit/core`; the UI keeps no mirror of an engine type.
 */

export { parseAppConfig, parseDeck } from "@swiperkit/schema";
export type {
  Action,
  ActionId,
  AppConfig,
  Card,
  CardId,
  ClassificationConfig,
  Deck,
  Direction,
  Effect,
  Issue,
  JsonPrimitive,
  JsonValue,
  MeterDef,
  MetersConfig,
  Outcome,
  PreferenceConfig,
  SessionState,
  TraitDef,
  TraitId,
  Traits,
} from "@swiperkit/schema";

export {
  clearSession,
  createEngine,
  createMemoryStore,
  createWebStore,
  loadSession,
  recordCompleted,
  saveSession,
} from "@swiperkit/core";
export type {
  Archetype,
  CategoryCount,
  CustomEffect,
  CustomResult,
  CustomSelector,
  Engine,
  EngineError,
  EngineErrorCode,
  EngineInput,
  KeyValueStore,
  Progress,
  Registry,
  Result,
  ResultSection,
  SessionEvent,
  SessionResult,
  StorageLike,
  TraitScore,
  Transition,
} from "@swiperkit/core";

import type { AppConfig } from "@swiperkit/schema";
export type FeedbackTiming = AppConfig["feedback"]["timing"];
