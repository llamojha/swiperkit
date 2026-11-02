// TravelTaste scene kit: flat shapes on a 300 x 240 canvas, one background plus three shape roles.
// A scene is data (SceneSpec). Colours are never written here: each role reads
// var(--sk-scene-<palette>-<role>, var(--sk-art-<role>)), so theme.css and the Haunted block own every colour.
// Original shapes drawn for this app. No text, no emoji, no raster, nothing traced.
import type { ReactElement } from "react";

export const SCENE_W = 300;
export const SCENE_H = 240;

/** Colour role of a shape: the scene background, or one of three shape colours (3 is the single bright detail). */
export type Role = "bg" | 1 | 2 | 3;

export type PaletteKey =
  | "huts"
  | "market"
  | "villa"
  | "museum"
  | "camper"
  | "rooftop"
  | "spa"
  | "cooking"
  | "lake"
  | "horizon";

export type Shape =
  | { k: "rect"; x: number; y: number; w: number; h: number; rx?: number; fill: Role }
  | { k: "circle"; cx: number; cy: number; r: number; fill: Role }
  | { k: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill: Role }
  | { k: "path"; d: string; fill?: Role; stroke?: Role; sw?: number };

export type SceneSpec = { palette: PaletteKey; shapes: readonly Shape[] };

/** CSS colour of a role in a palette, with the shared Haunted/base role as fallback. */
export function roleColor(palette: PaletteKey, role: Role): string {
  return `var(--sk-scene-${palette}-${role}, var(--sk-art-${role}))`;
}

// ---- primitives: each returns shapes, none of them draws text ----

export const rect = (x: number, y: number, w: number, h: number, fill: Role, rx?: number): Shape =>
  rx === undefined ? { k: "rect", x, y, w, h, fill } : { k: "rect", x, y, w, h, rx, fill };
export const circle = (cx: number, cy: number, r: number, fill: Role): Shape => ({ k: "circle", cx, cy, r, fill });
export const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: Role): Shape => ({ k: "ellipse", cx, cy, rx, ry, fill });
export const poly = (d: string, fill: Role): Shape => ({ k: "path", d, fill });
export const line = (d: string, stroke: Role, sw = 4): Shape => ({ k: "path", d, stroke, sw });

/** Sun or moon disc. */
export const sun = (cx: number, cy: number, r: number, fill: Role = 3): Shape[] => [circle(cx, cy, r, fill)];

/** Flat ground band from `y` to the bottom edge. */
export const ground = (y: number, fill: Role): Shape[] => [rect(-10, y, 320, SCENE_H + 20 - y, fill)];

/** Rolling ridge: a smooth wave whose top edge sits near `y`. */
export const ridge = (y: number, amp: number, fill: Role, flip = false): Shape[] => {
  const a = flip ? -amp : amp;
  return [poly(`M-10 ${y} Q75 ${y - a} 150 ${y} T310 ${y} V${SCENE_H + 20} H-10Z`, fill)];
};

/** Triangular peak; `cap` adds a snow-like tip in another role. */
export const peak = (x: number, top: number, half: number, base: number, fill: Role, cap?: Role): Shape[] => {
  const out: Shape[] = [poly(`M${x - half} ${base} L${x} ${top} L${x + half} ${base}Z`, fill)];
  if (cap !== undefined) {
    const f = 0.3;
    const cy = top + (base - top) * f;
    out.push(poly(`M${x} ${top} L${x - half * f} ${cy} L${x - half * f * 0.35} ${cy + 6} L${x} ${cy - 2} L${x + half * f * 0.4} ${cy + 7} L${x + half * f} ${cy}Z`, cap));
  }
  return out;
};

/** Small pine tree standing on `base`. */
export const pine = (x: number, base: number, h: number, fill: Role): Shape[] => [
  poly(`M${x} ${base - h} L${x + h * 0.3} ${base - h * 0.2} H${x - h * 0.3}Z`, fill),
  rect(x - h * 0.05, base - h * 0.2, h * 0.1, h * 0.2, fill),
];

/** Round tree. */
export const bush = (x: number, base: number, r: number, fill: Role): Shape[] => [circle(x, base - r, r, fill), rect(x - r * 0.1, base - r * 0.4, r * 0.2, r * 0.4, fill)];

/** House with a gabled roof. `body` below, `roof` above, optional door in a third role. */
export const house = (x: number, base: number, w: number, h: number, body: Role, roof: Role, door?: Role): Shape[] => {
  const out: Shape[] = [rect(x, base - h, w, h, body), poly(`M${x - 4} ${base - h} L${x + w / 2} ${base - h - h * 0.5} L${x + w + 4} ${base - h}Z`, roof)];
  if (door !== undefined) out.push(rect(x + w / 2 - w * 0.12, base - h * 0.5, w * 0.24, h * 0.5, door));
  return out;
};

/** A row of square lit windows. */
export const windows = (points: readonly (readonly [number, number])[], size: number, fill: Role): Shape[] => points.map(([x, y]) => rect(x, y, size, size, fill));

/** Evenly spaced columns between a top and a base line. */
export const columns = (x: number, top: number, base: number, count: number, w: number, gap: number, fill: Role): Shape[] =>
  Array.from({ length: count }, (_, i) => rect(x + i * (w + gap), top, w, base - top, fill));

/** Outline ring (a stroked circle). */
export const ring = (cx: number, cy: number, r: number, stroke: Role, sw = 5): Shape => ({
  k: "path",
  d: `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0Z`,
  stroke,
  sw,
});

/** A person: head and body, `h` tall, standing on `base`. */
export const person = (x: number, base: number, h: number, body: Role, head: Role = body): Shape[] => [
  circle(x, base - h + h * 0.13, h * 0.13, head),
  rect(x - h * 0.15, base - h * 0.72, h * 0.3, h * 0.72, body, h * 0.12),
];

/** Striped market awning: a flat trapezoid. */
export const awning = (x: number, y: number, w: number, fill: Role): Shape[] => [poly(`M${x} ${y} h${w} l${w * 0.09} ${w * 0.3} h${-w * 1.18}Z`, fill)];

/** Small sail boat. */
export const boat = (x: number, y: number, s: number, hull: Role, sail: Role): Shape[] => [
  poly(`M${x - s} ${y} H${x + s} L${x + s * 0.7} ${y + s * 0.4} H${x - s * 0.7}Z`, hull),
  poly(`M${x} ${y - 2} V${y - s * 1.5} L${x + s * 0.8} ${y - 2}Z`, sail),
];

/** Three rising steam curves. */
export const steam = (x: number, y: number, gap: number, rise: number, stroke: Role): Shape[] =>
  [0, 1, 2].map((i) => {
    const sx = x + i * gap;
    return line(`M${sx} ${y} C${sx - 9} ${y - rise * 0.35} ${sx + 9} ${y - rise * 0.6} ${sx} ${y - rise}`, stroke, 5);
  });

/** Dots for stars or lights. */
export const dots = (points: readonly (readonly [number, number])[], r: number, fill: Role): Shape[] => points.map(([x, y]) => circle(x, y, r, fill));

/** A round arch opening: a body rectangle with a half-round hole in the background role. */
export const arch = (x: number, base: number, w: number, h: number, body: Role, hole: Role): Shape[] => [
  rect(x, base - h, w, h, body),
  poly(`M${x + w * 0.2} ${base} V${base - h * 0.6} a${w * 0.3} ${w * 0.3} 0 0 1 ${w * 0.6} 0 V${base}Z`, hole),
];

/** Thin horizontal strokes on water. */
export const ripples = (rows: readonly (readonly [number, number, number])[], fill: Role): Shape[] => rows.map(([x, y, w]) => rect(x, y, w, 3, fill, 1.5));

// ---- renderer ----

function renderShape(palette: PaletteKey, s: Shape, i: number): ReactElement {
  switch (s.k) {
    case "rect":
      return <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} {...(s.rx === undefined ? {} : { rx: s.rx })} fill={roleColor(palette, s.fill)} />;
    case "circle":
      return <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill={roleColor(palette, s.fill)} />;
    case "ellipse":
      return <ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={roleColor(palette, s.fill)} />;
    case "path":
      return s.stroke === undefined ? (
        <path key={i} d={s.d} fill={roleColor(palette, s.fill ?? 1)} />
      ) : (
        <path key={i} d={s.d} fill="none" stroke={roleColor(palette, s.stroke)} strokeWidth={s.sw ?? 4} strokeLinecap="round" strokeLinejoin="round" />
      );
  }
}

/**
 * Draws one scene. It fills its box and crops to it (slice), so the box can be wide or tall.
 * Decorative: hidden from assistive technology; the card text carries the meaning.
 */
export function Scene({ spec, className }: { spec: SceneSpec; className?: string }): ReactElement {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
      preserveAspectRatio="xMidYMid slice"
      width="100%"
      height="100%"
      aria-hidden="true"
      focusable="false"
      data-scene-palette={spec.palette}
      style={{ display: "block" }}
    >
      <rect x={-10} y={-10} width={SCENE_W + 20} height={SCENE_H + 20} fill={roleColor(spec.palette, "bg")} />
      {spec.shapes.map((s, i) => renderShape(spec.palette, s, i))}
    </svg>
  );
}
