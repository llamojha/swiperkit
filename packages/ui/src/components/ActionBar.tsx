"use client";
import { useId } from "react";
import type { Action, ActionId, Direction } from "../contract-stub";
import { KeyCap } from "./KeyCap";

export type ActionBarProps = {
  /** All declared actions. */
  actions: readonly Action[];
  available: readonly ActionId[];
  /** True when the screen is not playing or the session is not answering. */
  disabled: boolean;
  sublabel: (action: Action) => string | null;
  onAction: (actionId: ActionId) => void;
};

const ORDER: Record<Direction, number> = { left: 0, up: 1, down: 2, right: 3 };

/** One button per declared action, ordered left, up, down, right (Req 9). */
export function ActionBar({ actions, available, disabled, sublabel, onAction }: ActionBarProps) {
  const prefix = useId();
  const ordered = [...actions].sort((a, b) => ORDER[a.direction] - ORDER[b.direction]);
  return (
    <div className="sk-actions" data-count={ordered.length}>
      {ordered.map((a) => {
        const sub = sublabel(a);
        const subId = sub ? `${prefix}-${a.id}-sub` : undefined;
        const keyCap = <KeyCap keyName={a.key} />;
        return (
          <button
            key={a.id}
            type="button"
            className={`sk-action sk-action--${a.direction}`}
            data-action={a.id}
            aria-label={a.label}
            aria-keyshortcuts={a.key}
            aria-describedby={subId}
            disabled={disabled || !available.includes(a.id)}
            onClick={() => onAction(a.id)}
          >
            <span className="sk-action-top">
              {a.direction === "right" ? (
                <>
                  <span className="sk-action-label">{a.label}</span>
                  {keyCap}
                </>
              ) : (
                <>
                  {keyCap}
                  <span className="sk-action-label">{a.label}</span>
                </>
              )}
            </span>
            {sub ? (
              <span className="sk-action-sub" id={subId}>
                {sub}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
