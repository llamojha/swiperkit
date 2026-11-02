"use client";
import { useEffect, useRef, type ComponentType, type ReactNode } from "react";
import { Icon } from "./Icon";

export type StateKind = "loading" | "empty" | "error" | "resume";
export type StateIconSlot = ComponentType<{ kind: StateKind }>;

export type StateScreenProps = {
  kind: StateKind;
  title: string;
  body: string;
  icon?: StateIconSlot | undefined;
  /** Buttons or links (Try again, Keep going, Back). */
  children?: ReactNode;
};

/**
 * Loading, error, empty and resume screens. The error screen is an alert; the others are status.
 * Focus moves to the heading on every screen except loading (Req 3.6).
 */
export function StateScreen({ kind, title, body, icon: Slot, children }: StateScreenProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (kind !== "loading") heading.current?.focus();
  }, [kind]);
  return (
    <div className={`sk-state sk-state--${kind}`} role={kind === "error" ? "alert" : "status"}>
      {kind === "loading" ? <div className="sk-skeleton" aria-hidden="true" /> : null}
      <span className="sk-state-icon" aria-hidden="true">
        {Slot ? <Slot kind={kind} /> : <Icon name={kind} className="sk-i--state" />}
      </span>
      <span className="sk-state-ghost" aria-hidden="true">
        <Icon name="ghost" className="sk-i--state" />
      </span>
      <h2 ref={heading} tabIndex={-1}>
        {title}
      </h2>
      <p>{body}</p>
      {children}
    </div>
  );
}
