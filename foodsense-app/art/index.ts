import type { ComponentType } from "react";
import * as F from "./foods";
import { EmptyIcon, ErrorIcon, LeftIcon, LoadingIcon, ResumeIcon, ScoreIcon, StreakIcon } from "./icons";

export { Ghost, Mark } from "./icons";
export { EmptyIcon, ErrorIcon, LeftIcon, LoadingIcon, ResumeIcon, ScoreIcon, StreakIcon } from "./icons";

/** Picture per `card.meta.art` key in deck.json. One entry per key the deck uses (checked by the art-coverage test). */
export const FOOD_ART: Record<string, ComponentType> = {
  apple: F.Apple,
  carrot: F.Carrot,
  spread: F.Spread,
  cookie: F.Cookie,
  peas: F.Peas,
  donut: F.Donut,
  yogurt: F.Yogurt,
  bread: F.Bread,
  "ice-cream": F.IceCream,
  lentils: F.Lentils,
  tomato: F.Tomato,
  rice: F.Rice,
  salami: F.Salami,
  sweetcorn: F.Sweetcorn,
  "sausage-roll": F.SausageRoll,
  crisps: F.Crisps,
  "fizzy-orange": F.FizzyOrange,
  cola: F.Cola,
};

/** Stat icon per `StatView.kind`: points, streak, remaining. */
export const STAT_ICONS: Record<string, ComponentType> = {
  points: ScoreIcon,
  streak: StreakIcon,
  remaining: LeftIcon,
};

/** State icon per `StateKind`. */
export const STATE_ICONS: Record<"loading" | "empty" | "error" | "resume", ComponentType> = {
  loading: LoadingIcon,
  empty: EmptyIcon,
  error: ErrorIcon,
  resume: ResumeIcon,
};
