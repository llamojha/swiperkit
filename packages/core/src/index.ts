// @swiperkit/core -- framework-free engine. No React, no application domains.
// Behaviour is defined by the `swiper-core` spec in .kiro/specs/. Public re-exports only.
export { ok, err } from "./result.js";
export type { Result, EngineError, EngineErrorCode } from "./result.js";
export { createRng, shuffle } from "./random.js";
export { resolvePath, evaluateRule, resolveExpected } from "./rules.js";
export { defineRegistry } from "./registry.js";
export type { Registry, CustomEffect, CustomSelector, CustomResult } from "./registry.js";
export { createEngine } from "./engine.js";
export type { Engine, EngineInput, SessionEvent, Transition, Progress } from "./engine.js";
export {
  deckFingerprint,
  createMemoryStore,
  createWebStore,
  sessionKey,
  saveSession,
  loadSession,
  clearSession,
  recordCompleted,
  listCompleted,
} from "./persist.js";
export type { KeyValueStore, StorageLike, CompletedSummary } from "./persist.js";
export { selectArchetype } from "./scores.js";
export type { TraitScore, Archetype } from "./scores.js";
export type { LessonLine } from "./lessons.js";
export type { SessionResult, ResultSection, CategoryCount } from "./results.js";
