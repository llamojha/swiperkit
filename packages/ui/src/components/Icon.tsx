"use client";
import type { ReactElement } from "react";

// Generic UI glyphs (24 x 24, drawn with currentColor). Original shapes, no emoji.
export type IconName = "check" | "cross" | "up" | "down" | "ghost" | "loading" | "empty" | "error" | "resume";

const STROKE = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const SHAPES: Record<IconName, ReactElement> = {
  check: <path d="M5 12.5 L10 17.5 L19 7" strokeWidth={2.4} {...STROKE} />,
  cross: <path d="M6 6 L18 18 M18 6 L6 18" strokeWidth={2.4} {...STROKE} />,
  up: <path d="M12 5 L20 17 H4Z" fill="currentColor" />,
  down: <path d="M12 19 L4 7 H20Z" fill="currentColor" />,
  ghost: (
    <path
      fill="currentColor"
      fillRule="evenodd"
      d="M12 2.5C7.4 2.5 4.5 6 4.5 10.5V21.5L7.5 19L10 21.5L12 19.5L14 21.5L16.5 19L19.5 21.5V10.5C19.5 6 16.6 2.5 12 2.5ZM9.3 10a1.4 1.4 0 1 0 .01 0ZM14.7 10a1.4 1.4 0 1 0 .01 0Z"
    />
  ),
  loading: (
    <>
      <circle cx="5" cy="12" r="2.4" fill="currentColor" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
      <circle cx="19" cy="12" r="2.4" fill="currentColor" />
    </>
  ),
  empty: <rect x="5" y="3" width="14" height="18" rx="3" strokeWidth={2} strokeDasharray="3 3" {...STROKE} />,
  error: (
    <>
      <circle cx="12" cy="12" r="9" strokeWidth={2} {...STROKE} />
      <path d="M12 7V13" strokeWidth={2.4} {...STROKE} />
      <circle cx="12" cy="16.6" r="1.4" fill="currentColor" />
    </>
  ),
  resume: (
    <>
      <path d="M5.2 12a7 7 0 1 0 2.1-5" strokeWidth={2} {...STROKE} />
      <path d="M4.2 3.8V8.6H9" strokeWidth={2} {...STROKE} />
    </>
  ),
};

/** Always decorative: the words beside it carry the meaning. */
export function Icon({ name, className }: { name: IconName; className?: string | undefined }) {
  return (
    <svg className={className === undefined ? "sk-i" : `sk-i ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {SHAPES[name]}
    </svg>
  );
}
