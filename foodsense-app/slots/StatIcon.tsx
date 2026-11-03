import type { StatIconProps } from "@swiperkit/ui";
import { STAT_ICONS } from "../art";

/**
 * The icon of one stat, picked by the stat kind (points, streak, remaining). The visible value and label sit
 * beside it in the stat row, so the icon is never alone. Decorative.
 */
export default function StatIcon({ stat }: StatIconProps) {
  const Icon = STAT_ICONS[stat.kind];
  return Icon ? <Icon /> : null;
}
