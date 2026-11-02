import type { CSSProperties, ReactNode } from "react";

/**
 * Colour roles of one illustration. Each role reads the scene palette of its art key from `theme.css`
 * (`--sk-scene-<key>-1|2|3|bg`) and falls back to the shared `--sk-art-*` roles, so the Haunted variant
 * recolours every picture by pointing the scenes back at `--sk-art-*`. No colour is written in a component.
 */
export type Role = { fill: CSSProperties; line: CSSProperties };
export type Roles = { a: Role; b: Role; c: Role };

const role = (key: string, n: 1 | 2 | 3): Role => {
  const value = `var(--sk-scene-${key}-${n}, var(--sk-art-${n}))`;
  return { fill: { fill: value }, line: { fill: "none", stroke: value, strokeLinecap: "round", strokeLinejoin: "round" } };
};

export const rolesFor = (key: string): Roles => ({ a: role(key, 1), b: role(key, 2), c: role(key, 3) });

/** A 160 x 160 picture on a round backdrop. Decorative: the card name beside it carries the meaning. */
export function Scene({ id, children }: { id: string; children: (r: Roles) => ReactNode }) {
  return (
    <svg className={`fs-ill fs-ill--${id}`} viewBox="0 0 160 160" aria-hidden="true" focusable="false">
      <circle cx="80" cy="80" r="78" style={{ fill: `var(--sk-scene-${id}-bg, var(--sk-art-bg))` }} />
      {children(rolesFor(id))}
    </svg>
  );
}
