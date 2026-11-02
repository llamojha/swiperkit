"use client";
import type { ReactNode } from "react";

export type ThemeVariantToggleProps = {
  label: string;
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  icon?: ReactNode;
};

/** A toggle button: name from `label`, state from `aria-pressed`. The dot is a ring when off and filled when on. */
export function ThemeVariantToggle({ label, pressed, onPressedChange, icon }: ThemeVariantToggleProps) {
  return (
    <button type="button" className="sk-toggle" aria-pressed={pressed} onClick={() => onPressedChange(!pressed)}>
      {icon ? <span className="sk-toggle-icon" aria-hidden="true">{icon}</span> : null}
      <span>{label}</span>
      <span className="sk-toggle-dot" aria-hidden="true" data-on={pressed ? "true" : "false"} />
    </button>
  );
}
