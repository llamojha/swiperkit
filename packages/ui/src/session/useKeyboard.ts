"use client";
import { useEffect, useRef } from "react";
import type { Action, ActionId, SessionState } from "../contract-stub";

export type KeyboardOptions = {
  /** The playing screen is shown. */
  enabled: boolean;
  phase: SessionState["phase"];
  /** Actions available on the current card. */
  actions: readonly Action[];
  onAction: (actionId: ActionId) => void;
  /** Pause timing: advance on Enter. */
  onAdvance: () => void;
};

const TEXT_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
/** Elements that handle Enter themselves (a focused button's own click). */
const SELF_ACTIVATING = new Set(["BUTTON", "A", "SUMMARY"]);

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (TEXT_TAGS.has(target.tagName) || target.isContentEditable) return true;
  const attr = target.getAttribute("contenteditable");
  return attr !== null && attr !== "false";
}

/**
 * Document `keydown` map (Req 10). Action keys come from the config; Enter advances in the pause
 * phase. Modified, repeated, already handled and text-entry key events are ignored. The listener is
 * removed when the playing screen goes away.
 */
export function useKeyboard(options: KeyboardOptions): void {
  const latest = useRef(options);
  latest.current = options;
  const { enabled } = options;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.defaultPrevented) return;
      if (isEditable(e.target)) return;
      const o = latest.current;
      if (o.phase === "feedback") {
        if (e.key !== "Enter") return;
        if (e.target instanceof HTMLElement && SELF_ACTIVATING.has(e.target.tagName)) return;
        e.preventDefault();
        o.onAdvance();
        return;
      }
      if (o.phase !== "answering") return;
      const action = o.actions.find((a) => a.key === e.key);
      if (!action) return;
      e.preventDefault();
      o.onAction(action.id);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
