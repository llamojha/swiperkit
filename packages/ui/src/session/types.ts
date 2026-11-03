"use client";
import type { ComponentType } from "react";
import type { CardFaceProps } from "../components/Card";
import type { StatIconProps } from "../components/StatRow";
import type { StateKind } from "../components/StateScreen";
import type { CopyFn } from "../copy/copy";
import type {
  AppConfig,
  Deck,
  EngineError,
  Issue,
  Outcome,
  SessionResult,
  TraitScore,
} from "../contract-stub";

export type ResultsSlotProps = {
  result: SessionResult;
  config: AppConfig;
  deck: Deck;
  traitScores: readonly TraitScore[];
  copy: CopyFn;
};

export type SwipeSlots = {
  cardFace?: ComponentType<CardFaceProps> | undefined;
  cardBack?: ComponentType<Record<string, never>> | undefined;
  statIcon?: ComponentType<StatIconProps> | undefined;
  results?: ComponentType<ResultsSlotProps> | undefined;
  stateIcon?: ComponentType<{ kind: StateKind }> | undefined;
};

export type SwipeUiEvent =
  | { type: "session-start"; resumed: boolean; seed: number }
  | { type: "answer"; outcome: Outcome; via: "gesture" | "button" | "key" }
  | { type: "complete"; result: SessionResult }
  | { type: "restart"; seed: number }
  | { type: "error"; errors: readonly (Issue | EngineError | { code: "deck-load-failed"; message: string })[] }
  | { type: "diagnostic"; error: EngineError };

export type AnswerVia = "gesture" | "button" | "key";
