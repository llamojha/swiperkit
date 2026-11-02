"use client";
import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";

const nextFrame: (cb: () => void) => number =
  typeof requestAnimationFrame === "function" ? (cb) => requestAnimationFrame(cb) : (cb) => window.setTimeout(cb, 16);
const cancelFrame: (id: number) => void =
  typeof cancelAnimationFrame === "function" ? (id) => cancelAnimationFrame(id) : (id) => window.clearTimeout(id);

/**
 * One visually hidden polite, atomic live region per session; every announcement goes through it
 * (Req 15.1). The same text twice in a row clears the region first and sets the text again on the
 * next frame, so it is spoken again (Req 15.5).
 */
export function useAnnouncer(): { region: ReactElement; announce: (text: string) => void } {
  const [text, setText] = useState("");
  const last = useRef("");
  const frame = useRef<number | null>(null);

  const announce = useCallback((next: string) => {
    if (frame.current !== null) {
      cancelFrame(frame.current);
      frame.current = null;
    }
    if (next === "") {
      last.current = "";
      setText("");
      return;
    }
    if (next === last.current) {
      setText("");
      frame.current = nextFrame(() => {
        frame.current = null;
        setText(next);
      });
    } else {
      setText(next);
    }
    last.current = next;
  }, []);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelFrame(frame.current);
    },
    [],
  );

  const region = (
    <div className="sk-sr-only" aria-live="polite" aria-atomic="true" data-sk-live="">
      {text}
    </div>
  );
  return { region, announce };
}
