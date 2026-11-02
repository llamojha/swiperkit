import type { Direction } from "../contract-stub";

/** Pure drag maths (design "Gesture model"). No DOM access. */
export const DEAD_ZONE_PX = 10;
export const TAP_MAX_PX = 6;
export const MIN_THRESHOLD_PX = 70;
export const THRESHOLD_FRACTION = 0.28;
export const VERTICAL_DAMPING = 0.25;
export const VIEWPORT_MARGIN_PX = 12;

export type DragInput = {
  dx: number;
  dy: number;
  width: number;
  height: number;
  tiltMax: number;
  reduced: boolean;
  /** Directions of the actions available on this card. */
  directions: ReadonlySet<Direction>;
};

export type DragFrame = {
  /** After the dead zone, and only if an available action declares it. */
  direction: Direction | null;
  /** Raw offset along the direction axis (>= 0); 0 without a direction. */
  distance: number;
  /** max(70, 0.28 x size) along the dominant axis. */
  threshold: number;
  armed: boolean;
  translate: { x: number; y: number };
  /** Degrees. 0 under reduced motion. */
  rotate: number;
  /** min(1, distance / threshold x 2.5); 0 without a direction. */
  pillOpacity: number;
};

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

export function dragFrame(i: DragInput): DragFrame {
  const horizontal = Math.abs(i.dx) >= Math.abs(i.dy);
  const offset = horizontal ? i.dx : i.dy;
  const size = horizontal ? i.width : i.height;
  const threshold = Math.max(MIN_THRESHOLD_PX, THRESHOLD_FRACTION * size);

  let direction: Direction | null = null;
  if (Math.abs(offset) > DEAD_ZONE_PX) {
    const candidate: Direction = horizontal ? (offset > 0 ? "right" : "left") : offset > 0 ? "down" : "up";
    if (i.directions.has(candidate)) direction = candidate;
  }
  const distance = direction === null ? 0 : Math.abs(offset);

  const translate = horizontal
    ? { x: i.dx, y: i.dy * VERTICAL_DAMPING }
    : { x: i.dx * VERTICAL_DAMPING, y: i.dy };
  const rotate = i.reduced || i.width <= 0 ? 0 : clamp(i.dx / (i.width / 2), -1, 1) * i.tiltMax;

  return {
    direction,
    distance,
    threshold,
    armed: direction !== null && distance >= threshold,
    translate,
    rotate,
    pillOpacity: direction === null ? 0 : Math.min(1, (distance / threshold) * 2.5),
  };
}

/**
 * One pass of the viewport clamp: returns the translateX that keeps the visible choice pill at
 * least `margin` px inside the viewport. The caller re-measures and repeats (up to three passes).
 * The commit threshold always uses the raw distance, never this value.
 */
export function clampToViewport(
  translateX: number,
  pillRect: { left: number; right: number },
  viewportWidth: number,
  margin: number = VIEWPORT_MARGIN_PX,
): number {
  const over =
    pillRect.right > viewportWidth - margin
      ? pillRect.right - (viewportWidth - margin)
      : pillRect.left < margin
        ? pillRect.left - margin
        : 0;
  return translateX - over;
}

export function isTap(totalMovement: number): boolean {
  return totalMovement < TAP_MAX_PX;
}

export function releaseOutcome(f: DragFrame): { commit: Direction } | { springBack: true } {
  return f.armed && f.direction !== null ? { commit: f.direction } : { springBack: true };
}
