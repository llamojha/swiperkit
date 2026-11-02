"use client";
import { useEffect, useRef } from "react";
import type { Direction } from "../contract-stub";
import { springBack, readNumber } from "./motion";
import { clampToViewport, dragFrame, isTap, releaseOutcome, type DragFrame } from "./math";

export type DragEnd = { kind: "commit"; direction: Direction } | { kind: "spring-back" } | { kind: "tap" };

export type PointerDragOptions = {
  /** Phase answering on the playing screen. */
  enabled: boolean;
  /** Directions of the actions available on this card. */
  directions: ReadonlySet<Direction>;
  reducedMotion: boolean;
  /** Called with each throttled frame while dragging. */
  onFrame: (frame: DragFrame) => void;
  /** Called once when the pointer is released or cancelled. */
  onEnd: (end: DragEnd) => void;
};

const MAX_CLAMP_PASSES = 3;
const raf: (cb: () => void) => number =
  typeof requestAnimationFrame === "function" ? (cb) => requestAnimationFrame(cb) : (cb) => window.setTimeout(cb, 16);
const caf: (id: number) => void =
  typeof cancelAnimationFrame === "function" ? (id) => cancelAnimationFrame(id) : (id) => window.clearTimeout(id);

type Drag = { id: number; x: number; y: number; dx: number; dy: number; tilt: number; frame: number | null };

/**
 * Pointer Events binding for the interactive card (Req 6). The card moves by inline `transform`
 * (no React state per frame); the caller gets frames for the choice pill and the preview.
 * Release handling is synchronous: a pending frame is applied before the outcome is decided.
 */
export function usePointerDrag(el: HTMLElement | null, options: PointerDragOptions): void {
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    if (!el) return;
    let drag: Drag | null = null;

    const frameFor = (d: Drag): DragFrame => {
      const o = latest.current;
      return dragFrame({
        dx: d.dx,
        dy: d.dy,
        width: el.offsetWidth,
        height: el.offsetHeight,
        tiltMax: d.tilt,
        reduced: o.reducedMotion,
        directions: o.directions,
      });
    };

    const place = (f: DragFrame, x: number) => {
      el.style.transform = `translate(${x}px, ${f.translate.y}px) rotate(${f.rotate}deg)`;
    };

    const apply = (d: Drag): DragFrame => {
      const f = frameFor(d);
      let x = f.translate.x;
      place(f, x);
      // Keep the visible choice pill inside the viewport; the threshold still uses the raw distance.
      if (f.direction === "left" || f.direction === "right") {
        const pill = el.querySelector<HTMLElement>(`[data-pill="${f.direction}"]`);
        for (let pass = 0; pill && pass < MAX_CLAMP_PASSES; pass++) {
          const r = pill.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) break; // not laid out
          const next = clampToViewport(x, r, document.documentElement.clientWidth);
          if (next === x) break;
          x = next;
          place(f, x);
        }
      }
      latest.current.onFrame(f);
      return f;
    };

    const flush = (d: Drag) => {
      if (d.frame !== null) {
        caf(d.frame);
        d.frame = null;
      }
    };

    const finish = (d: Drag, cancelled: boolean) => {
      flush(d);
      drag = null;
      el.removeAttribute("data-dragging");
      try {
        el.releasePointerCapture?.(d.id);
      } catch {
        /* pointer already released */
      }
      const o = latest.current;
      if (cancelled) {
        void springBack(el, { reduced: o.reducedMotion });
        o.onEnd({ kind: "spring-back" });
        return;
      }
      if (isTap(Math.hypot(d.dx, d.dy))) {
        el.style.transform = "";
        o.onEnd({ kind: "tap" });
        return;
      }
      const outcome = releaseOutcome(frameFor(d));
      if ("commit" in outcome) {
        o.onEnd({ kind: "commit", direction: outcome.commit });
      } else {
        void springBack(el, { reduced: o.reducedMotion });
        o.onEnd({ kind: "spring-back" });
      }
    };

    const onDown = (e: PointerEvent) => {
      if (!latest.current.enabled || drag !== null) return;
      if (!e.isPrimary || e.button > 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, tilt: readNumber(el, "--sk-tilt-max"), frame: null };
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        /* capture is best effort */
      }
      el.setAttribute("data-dragging", "true");
    };

    const onMove = (e: PointerEvent) => {
      const d = drag;
      if (!d || e.pointerId !== d.id) return;
      d.dx = e.clientX - d.x;
      d.dy = e.clientY - d.y;
      if (d.frame === null) {
        d.frame = raf(() => {
          d.frame = null;
          if (drag === d) apply(d);
        });
      }
    };

    const onUp = (e: PointerEvent) => {
      const d = drag;
      if (!d || e.pointerId !== d.id) return;
      d.dx = e.clientX - d.x;
      d.dy = e.clientY - d.y;
      finish(d, false);
    };

    const onCancel = (e: PointerEvent) => {
      const d = drag;
      if (!d || e.pointerId !== d.id) return;
      finish(d, true);
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    el.addEventListener("lostpointercapture", onCancel);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      el.removeEventListener("lostpointercapture", onCancel);
      if (drag) flush(drag);
      el.removeAttribute("data-dragging");
    };
  }, [el]);
}
