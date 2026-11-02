import type { StatIconProps } from "@swiperkit/ui";
import { TRAIT_IDS, TraitIcon } from "../art/icons";
import type { TraitId } from "../art/scenes";

const isTrait = (id: string): id is TraitId => (TRAIT_IDS as readonly string[]).includes(id);

/**
 * The trait silhouette filled from the bottom by the score. Not seen yet (`fill` null) draws it empty.
 * The visible value and name sit beside it in the stat row, so the icon is never alone. Decorative.
 */
export default function StatIcon({ stat }: StatIconProps) {
  if (!isTrait(stat.id)) return null;
  return (
    <span className="tt-gauge">
      <TraitIcon trait={stat.id} value={stat.fill ?? undefined} />
    </span>
  );
}
