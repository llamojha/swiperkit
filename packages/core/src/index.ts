// @swiperkit/core -- framework-free engine. No React, no application domains.
// Behaviour is defined by the `swiper-core` spec in .kiro/specs/. Public re-exports only.
export { ok, err } from "./result.js";
export type { Result, EngineError, EngineErrorCode } from "./result.js";
export { createRng, shuffle } from "./random.js";
export { resolvePath, evaluateRule, resolveExpected } from "./rules.js";
