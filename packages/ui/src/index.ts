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

export { ActionBar } from "./components/ActionBar";
export type { ActionBarProps } from "./components/ActionBar";
export { Card } from "./components/Card";
export type { CardFaceProps, CardProps } from "./components/Card";
export { CardStack } from "./components/CardStack";
export type { CardStackProps } from "./components/CardStack";
export { Feedback } from "./components/Feedback";
export type { FeedbackProps } from "./components/Feedback";
export { Progress } from "./components/Progress";
export type { ProgressProps } from "./components/Progress";
export { Results } from "./components/Results";
export type { ResultsProps } from "./components/Results";
export { StatRow } from "./components/StatRow";
export type { StatIconProps, StatRowProps } from "./components/StatRow";
export { ThemeVariantToggle } from "./components/ThemeVariantToggle";
export type { ThemeVariantToggleProps } from "./components/ThemeVariantToggle";

export { SwipeSession } from "./session/SwipeSession";
export type { SwipeSessionProps } from "./session/SwipeSession";
export type { ResultsSlotProps, SwipeSlots, SwipeUiEvent } from "./session/types";
