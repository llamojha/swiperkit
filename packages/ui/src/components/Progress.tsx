"use client";

export type ProgressProps = { answered: number; total: number; label: string; valueText: string };

/** Thin progress line with progressbar semantics. `answered` never shows above `total` (Req 16.4). */
export function Progress({ answered, total, label, valueText }: ProgressProps) {
  const now = Math.max(0, Math.min(answered, total));
  const pct = total > 0 ? (now / total) * 100 : 0;
  return (
    <div
      className="sk-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={now}
      aria-valuetext={valueText}
    >
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}
