"use client";
// @swiperkit/ui -- React rendering layer. Defined by the `swiper-ui` spec in .kiro/specs/.
// Public re-exports only (Req N1): a new export is a contract change.
export { defaultCopy } from "./copy/defaults";
export { formatCopy } from "./copy/copy";
export type { CopyFn, CopyKey, CopyOverrides } from "./copy/copy";
export { DELTA_HOLD_MS } from "./views/deltas";
export type { StatSpec, StatView } from "./views/stats";
export type { FeedbackView } from "./views/feedback";
export type { Direction } from "./contract-stub";
