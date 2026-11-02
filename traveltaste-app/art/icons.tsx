// TravelTaste icons: six trait silhouettes (fill from the bottom like gauges), the wordmark mark, the ghost, and four state icons.
// All are flat SVG on a 24 x 24 grid, drawn with currentColor or token colours only. No text, no emoji. Decorative: aria-hidden.
import { useId, type ReactElement } from "react";
import type { TraitId } from "./scenes";

export const TRAIT_IDS = ["adventure", "culture", "food", "nature", "nightlife", "relaxation"] as const satisfies readonly TraitId[];

/** Silhouette paths. They span y 2 to 22, so a fill from the bottom reads as a gauge. */
export const TRAIT_PATHS: Record<TraitId, string> = {
  adventure: "M1.5 22 L9 6 L13 14 L16 9.5 L22.5 22Z",
  culture: "M12 2 L22 8 H2Z M4 10 h3 v9 H4Z M10.5 10 h3 v9 h-3Z M17 10 h3 v9 h-3Z M2 20 h20 v2 H2Z",
  food: "M2 11 H22 A10 10 0 0 1 2 11Z M9 19.5 h6 v2.5 H9Z M15 2 L16.4 3 L11.5 9.5 L10.2 8.5Z M19 3 L20.3 4 L16.8 9.5 L15.5 8.5Z",
  nature: "M12 2 C19 8 19 15 12 20 C5 15 5 8 12 2Z M11 18 h2 v4 h-2Z",
  nightlife: "M16 2.5 A10 10 0 1 0 21.5 17.5 A8.3 8.3 0 0 1 16 2.5Z",
  relaxation: "M4 14 A8 8 0 0 1 20 14Z M2 16 h20 v2 H2Z M5 20 h14 v2 H5Z",
};

/**
 * One trait gauge: the silhouette in the empty colour with the accent fill rising from the bottom.
 * `value` is 0..1; leave it undefined for a trait not seen yet (nothing is filled).
 * The fill is a transform, so it glides under the theme's feedback duration and stops under reduced motion.
 */
export function TraitIcon({ trait, value, className }: { trait: TraitId; value?: number | undefined; className?: string }): ReactElement {
  const id = useId();
  const clip = `tt-clip-${id.replace(/[^a-zA-Z0-9]/g, "")}`;
  const d = TRAIT_PATHS[trait];
  const v = value === undefined ? null : Math.min(1, Math.max(0, value));
  return (
    <svg className={className} viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" focusable="false" style={{ display: "block" }}>
      <path d={d} fill="var(--sk-color-gauge)" />
      {v === null ? null : (
        <>
          <clipPath id={clip}>
            <path d={d} />
          </clipPath>
          <g clipPath={`url(#${clip})`}>
            <rect
              x={0}
              y={2}
              width={24}
              height={22}
              fill="var(--sk-color-accent)"
              style={{ transform: `translateY(${(1 - v) * 20}px)`, transition: "transform var(--sk-motion-feedback, 420ms) ease" }}
            />
          </g>
        </>
      )}
    </svg>
  );
}

/** Wordmark mark: a ring with a compass needle. Reads currentColor. */
export function Mark({ className }: { className?: string }): ReactElement {
  return (
    <svg className={className} viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" focusable="false" style={{ display: "block" }}>
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 4.5 L15.5 12 L12 19.5 L8.5 12Z" fill="currentColor" />
    </svg>
  );
}

/** The one Haunted motif: a small ghost with a wavy hem. Reads currentColor. */
export function Ghost({ className }: { className?: string }): ReactElement {
  return (
    <svg className={className} viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" focusable="false" style={{ display: "block" }}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M12 2.5C7.6 2.5 4.5 5.8 4.5 10.3V21.5L7.2 19.2L9.6 21.5L12 19.2L14.4 21.5L16.8 19.2L19.5 21.5V10.3C19.5 5.8 16.4 2.5 12 2.5ZM9.4 9.6a1.5 1.5 0 1 0 .01 0ZM14.6 9.6a1.5 1.5 0 1 0 .01 0ZM10.2 14.2h3.6a1.8 1.8 0 0 1-3.6 0Z"
      />
    </svg>
  );
}

export type StateKind = "loading" | "empty" | "error" | "resume";

const STROKE = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const STATE_SHAPES: Record<StateKind, ReactElement> = {
  // three stops on a path
  loading: (
    <>
      <path d="M3 17 C8 17 8 7 12 7 S16 17 21 17" {...STROKE} strokeDasharray="1 4" />
      <circle cx="4" cy="17" r="2" fill="currentColor" />
      <circle cx="12" cy="7" r="2" fill="currentColor" />
      <circle cx="20" cy="17" r="2" fill="currentColor" />
    </>
  ),
  // an empty frame on a horizon
  empty: (
    <>
      <rect x="3.500" y="4.500" width="17" height="13" rx="2" {...STROKE} />
      <path d="M3.500 14 H20.500" {...STROKE} strokeDasharray="2 3" />
      <path d="M12 20.500 V18" {...STROKE} />
    </>
  ),
  // a signpost with a broken arm
  error: (
    <>
      <path d="M12 3 V21" {...STROKE} />
      <path d="M12 6 H18 L20.500 8.500 L18 11 H12" {...STROKE} />
      <path d="M12 14 H7 M5.500 15.500 L4 17 M7 14 L5 12.500" {...STROKE} />
    </>
  ),
  // a bookmark on a folded map
  resume: (
    <>
      <path d="M3 6 L9 4 L15 6 L21 4 V18 L15 20 L9 18 L3 20Z" {...STROKE} />
      <path d="M9 4 V18 M15 6 V20" {...STROKE} />
    </>
  ),
};

/** State icon for the `stateIcon` slot. The shared sk-state-* classes switch it for the ghost under Haunted. */
export function StateArt({ kind }: { kind: StateKind }): ReactElement {
  return (
    <>
      <span className="sk-state-icon">
        <svg className="sk-i sk-i--state" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          {STATE_SHAPES[kind]}
        </svg>
      </span>
      <span className="sk-state-ghost">
        <Ghost className="sk-i sk-i--state" />
      </span>
    </>
  );
}

/** Card back for the `cardBack` slot: the mark, or the ghost under Haunted (shared sk-back-* classes). */
export function BackArt(): ReactElement {
  return (
    <>
      <span className="sk-back-mark" style={{ color: "var(--sk-color-accent)" }}>
        <svg className="sk-i" style={{ width: "calc(var(--sk-space-unit) * 14)", height: "calc(var(--sk-space-unit) * 14)" }} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M12 4.5 L15.5 12 L12 19.5 L8.5 12Z" fill="currentColor" />
        </svg>
      </span>
      <span className="sk-back-ghost">
        <Ghost className="sk-i" />
      </span>
    </>
  );
}
