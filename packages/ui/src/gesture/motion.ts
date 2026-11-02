import type { Direction } from "../contract-stub";

/**
 * Card motion with the element animation API and a no-`animate` fallback (Req 8.5).
 * Durations come from tokens. A duration of 0 (reduced motion, or a missing token) finishes at
 * once: nothing here ever waits on `transitionend`.
 */
export const FLY_DISTANCE = 1.3;
export const FLY_TILT = 1.6;
const REST = "translate(0px, 0px) rotate(0deg)";

/** Reads a custom property as milliseconds ("280ms" or "0.28s"). Missing or invalid gives 0. */
export function readDurationMs(el: Element, token: string): number {
  const raw = getComputedStyle(el).getPropertyValue(token).trim();
  const n = Number.parseFloat(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return raw.endsWith("ms") ? n : raw.endsWith("s") ? n * 1000 : n;
}

/** Reads a custom property as a plain number ("10deg" gives 10). Missing or invalid gives 0. */
export function readNumber(el: Element, token: string): number {
  const n = Number.parseFloat(getComputedStyle(el).getPropertyValue(token).trim());
  return Number.isFinite(n) ? n : 0;
}

function readString(el: Element, token: string, fallback: string): string {
  const raw = getComputedStyle(el).getPropertyValue(token).trim();
  return raw === "" ? fallback : raw;
}

function run(el: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions): Promise<void> {
  if (typeof el.animate !== "function" || Number(options.duration ?? 0) <= 0) return Promise.resolve();
  try {
    return el.animate(keyframes, options).finished.then(
      () => undefined,
      () => undefined,
    );
  } catch {
    return Promise.resolve();
  }
}

function currentTransform(el: HTMLElement): string {
  return el.style.transform !== "" && el.style.transform !== "none" ? el.style.transform : REST;
}

/** The answered card leaves in the committed direction, then stays invisible. */
export function flyOff(el: HTMLElement, direction: Direction, opts: { reduced: boolean }): Promise<void> {
  const from = currentTransform(el);
  if (opts.reduced) {
    el.style.opacity = "0";
    return run(el, [{ opacity: 1 }, { opacity: 0 }], { duration: readDurationMs(el, "--sk-motion-fade"), fill: "forwards" });
  }
  const tilt = readNumber(el, "--sk-tilt-max");
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  const horizontal = direction === "left" || direction === "right";
  const x = horizontal ? sign * FLY_DISTANCE * el.offsetWidth : 0;
  const y = horizontal ? 0 : sign * FLY_DISTANCE * el.offsetHeight;
  const rotate = horizontal ? sign * FLY_TILT * tilt : 0;
  const to = `translate(${x}px, ${y}px) rotate(${rotate}deg)`;
  const duration = readDurationMs(el, "--sk-motion-fly");
  // End state first: if animate is missing or the duration is 0, the card is already gone.
  el.style.transform = to;
  el.style.opacity = "0";
  return run(el, [{ transform: from, opacity: 1 }, { transform: to, opacity: 0 }], {
    duration,
    easing: readString(el, "--sk-motion-ease-fly", "ease-in"),
    fill: "forwards",
  });
}

/** The card returns to rest. Instant under reduced motion. */
export function springBack(el: HTMLElement, opts: { reduced: boolean }): Promise<void> {
  const from = currentTransform(el);
  el.style.transform = "";
  if (opts.reduced) return Promise.resolve();
  return run(el, [{ transform: from }, { transform: REST }], {
    duration: readDurationMs(el, "--sk-motion-return"),
    easing: readString(el, "--sk-motion-ease-return", "ease-out"),
  });
}

/** The new card flips in from its back. Skipped under reduced motion. */
export function flipIn(el: HTMLElement, opts: { reduced: boolean }): Promise<void> {
  if (opts.reduced) return Promise.resolve();
  return run(
    el,
    [{ transform: "perspective(3200px) rotateY(180deg)" }, { transform: "perspective(3200px) rotateY(0deg)" }],
    { duration: readDurationMs(el, "--sk-motion-flip"), easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
  );
}
