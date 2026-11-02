import type { CSSProperties } from "react";

/* Small flat icons, 24 x 24, drawn with currentColor so the text colour (and the Haunted palette) decides.
   They are decorative: a visible label and value always sit beside them, so nothing here has a name. */

const base = { viewBox: "0 0 24 24", "aria-hidden": true, focusable: "false" } as const;
const stroke = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** FoodSense wordmark mark: a leaf on a round badge. `size` is in px; it is set inline so no class can override it. */
export function Mark({ size = 96 }: { size?: number }) {
  const style: CSSProperties = { width: size, height: size, display: "block" };
  return (
    <svg {...base} style={style}>
      <circle cx="12" cy="12" r="11" style={{ fill: "var(--sk-color-accent)" }} />
      <path d="M6.5 16.5C6.5 9.5 11.5 6.5 17.5 6.5 17.5 12.5 14.5 17.5 7.5 17.5Z" style={{ fill: "var(--sk-color-on-accent)" }} />
    </svg>
  );
}

/** Friendly ghost for the Haunted motif: round head, wavy hem, two eyes and a small mouth. */
export function Ghost({ size = 96 }: { size?: number }) {
  const style: CSSProperties = { width: size, height: size, display: "block", color: "var(--sk-color-accent)" };
  return (
    <svg {...base} style={style}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M12 2.5C7.6 2.5 5 5.800 5 10.200V21l2.300-2 2.200 2 2.500-2 2.500 2 2.200-2 2.300 2V10.200C19 5.800 16.400 2.500 12 2.500ZM9.200 9.200a1.300 1.600 0 1 0 .01 0ZM14.800 9.200a1.300 1.600 0 1 0 .01 0ZM10.400 13.200q1.600 1.800 3.200 0Z"
      />
    </svg>
  );
}

export const ScoreIcon = () => (
  <svg {...base} className="sk-i">
    <path fill="currentColor" d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.4 6.1 20.8l1.3-6.7L2.5 9.5l6.6-.8z" />
  </svg>
);

export const StreakIcon = () => (
  <svg {...base} className="sk-i">
    <path fill="currentColor" d="M12.5 2c.6 3.3-1.6 5-3.2 6.9C7.8 10.6 7 12.1 7 14a5 5 0 0 0 10 0c0-1.6-.6-2.8-1.5-3.8-.2 1.2-.8 2-1.700 2.300.6-3.500-.2-7.500-1.300-10.500z" />
  </svg>
);

export const LeftIcon = () => (
  <svg {...base} className="sk-i">
    <rect fill="currentColor" opacity="0.45" x="7" y="2.5" width="13" height="17" rx="2.5" transform="rotate(8 13.5 11)" />
    <rect fill="currentColor" x="4" y="4.5" width="13" height="17" rx="2.5" />
  </svg>
);

/** State-screen icons are food-shaped: a plate, an empty bowl, a bowl with a spilt drop, a steaming bowl. */
const state = { ...base, className: "sk-i sk-i--state" } as const;

export const LoadingIcon = () => (
  <svg {...state}>
    <circle cx="12" cy="12" r="9" strokeWidth={2} {...stroke} />
    <circle cx="12" cy="12" r="4.5" fill="currentColor" />
  </svg>
);

export const EmptyIcon = () => (
  <svg {...state}>
    <path d="M3 11h18a9 9 0 0 1-18 0Z" strokeWidth={2} {...stroke} />
  </svg>
);

export const ErrorIcon = () => (
  <svg {...state}>
    <path fill="currentColor" d="M3 13.500h18a9 9 0 0 1-18 0Z" />
    <path fill="currentColor" d="M12 2.500c2.500 3 3.500 4.600 3.500 6a3.500 3.500 0 0 1-7 0c0-1.400 1-3 3.500-6Z" />
  </svg>
);

export const ResumeIcon = () => (
  <svg {...state}>
    <path fill="currentColor" d="M3 13.500h18a9 9 0 0 1-18 0Z" />
    <path d="M8 3.500c-1.500 2 1.500 3 0 5.500M12 2.500c-1.500 2 1.500 3 0 6.500M16 3.500c-1.500 2 1.500 3 0 5.500" strokeWidth={1.800} {...stroke} />
  </svg>
);
