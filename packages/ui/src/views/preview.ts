import type { Action, AppConfig, Card, Effect, TraitId } from "../contract-stub";
import { joinList, type CopyFn } from "../copy/copy";

export type PreviewMark = { direction: "up" | "down"; strength: 1 | 2 | 3 };
export type Preview = {
  marks: ReadonlyMap<TraitId, PreviewMark>;
  /** The live line that replaces the faint line, or null when nothing is marked. */
  line: string | null;
};

export const NO_PREVIEW: Preview = { marks: new Map(), line: null };

export function strengthOf(weight: number): 1 | 2 | 3 {
  return weight <= 1 / 3 ? 1 : weight <= 2 / 3 ? 2 : 3;
}

/** Sum of the `traits` coefficients of one effect list. Custom effects are not previewed (U6). */
export function traitCoefficient(effects: readonly Effect[] | undefined): number {
  let sum = 0;
  for (const e of effects ?? []) if ("traits" in e) sum += e.traits;
  return sum;
}

/**
 * What dragging `action` on `card` will do (preference mode only, Req 12).
 * Marks every declared trait the card carries (weight > 0) when the summed coefficient is not 0.
 * Classification never previews: it would reveal the answer (Req 12.7).
 */
export function previewFor(input: {
  config: AppConfig;
  card: Pick<Card, "traits">;
  action: Pick<Action, "id" | "label">;
  copy: CopyFn;
}): Preview {
  const { config, card, action, copy } = input;
  if (config.mode !== "preference") return NO_PREVIEW;
  const c = traitCoefficient(config.effects[action.id]);
  if (c === 0) return NO_PREVIEW;

  const direction = c > 0 ? "up" : "down";
  const carried = config.traits.items
    .map((t, order) => ({ id: t.id, label: t.label, weight: card.traits[t.id] ?? 0, order }))
    .filter((t) => t.weight > 0);
  if (carried.length === 0) return NO_PREVIEW;

  const marks = new Map<TraitId, PreviewMark>();
  for (const t of carried) marks.set(t.id, { direction, strength: strengthOf(t.weight) });

  const names = [...carried].sort((a, b) => b.weight - a.weight || a.order - b.order).map((t) => t.label);
  const line = copy(direction === "up" ? "preview.up" : "preview.down", {
    action: action.label,
    traits: joinList(names, copy("list.and")),
  });
  return { marks, line };
}
