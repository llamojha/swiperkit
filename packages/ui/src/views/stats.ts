import type { AppConfig, MetersConfig, Progress, TraitId, TraitScore } from "../contract-stub";
import type { CopyFn } from "../copy/copy";

export type StatSpec =
  | { kind: "points" | "streak" | "best-streak" | "remaining" | "answered" }
  | { kind: "trait"; trait: TraitId }
  | { kind: "meter"; meter: string };

export type StatView = {
  /** "points", "streak", ..., or the trait id. */
  id: string;
  kind: StatSpec["kind"];
  /** Visible text label. */
  label: string;
  /** Visible value: "3", "62%", "--". */
  value: string;
  /** Screen-reader sentence. */
  sentence: string;
  /** 0..1 gauge fill for traits, null otherwise. */
  fill: number | null;
  seen: boolean;
  preview: { direction: "up" | "down"; strength: 1 | 2 | 3 } | null;
  /** A preview is active and this stat is not marked. */
  dimmed: boolean;
  /** `key` changes per answer to restart the fade. `tone` is set for bars; traits and counters derive it from the sign. */
  delta: { value: number; key: number; tone?: "good" | "bad" | "muted" | undefined } | null;
  /** Bars only: which end of the gauge ends the run. */
  loss?: "min" | "max" | "both" | undefined;
  /** Bars only: the optional icon lookup key from the config. */
  icon?: string | undefined;
  /** Changes when the value changes. */
  pulseKey: number;
};

export const UNSEEN_VALUE = "--";

/** Default stats by mode (Req 11.2). */
export function defaultStats(config: AppConfig): StatSpec[] {
  if (config.mode === "classification") {
    return [{ kind: "points" }, { kind: "streak" }, { kind: "remaining" }];
  }
  if (config.mode === "meters") return config.meters.items.map((m) => ({ kind: "meter", meter: m.id }));
  return (config.traits?.items ?? []).map((t) => ({ kind: "trait", trait: t.id }));
}

export type StatsInput = {
  specs: readonly StatSpec[];
  counters: { points: number; streak: number; bestStreak: number };
  progress: Pick<Progress, "answered" | "total">;
  traitScores: readonly TraitScore[];
  /** Meters mode: the config block and the current bar values (`state.meters`). */
  meters?: { config: MetersConfig; values: Readonly<Record<string, number>> } | undefined;
  copy: CopyFn;
};

const COUNTER_COPY = {
  points: ["stat.points.label", "stat.points.sentence"],
  streak: ["stat.streak.label", "stat.streak.sentence"],
  "best-streak": ["stat.bestStreak.label", "stat.bestStreak.sentence"],
  remaining: ["stat.remaining.label", "stat.remaining.sentence"],
  answered: ["stat.answered.label", "stat.answered.sentence"],
} as const;

/** Builds the base views. Preview, delta and pulse are layered on by `decorateStats`. */
export function buildStats(input: StatsInput): StatView[] {
  const { counters, progress, traitScores, copy } = input;
  return input.specs.map((spec): StatView => {
    if (spec.kind === "meter") return meterView(spec.meter, input);
    if (spec.kind === "trait") {
      const score = traitScores.find((t) => t.trait === spec.trait);
      const label = score?.label ?? spec.trait;
      const seen = score?.seen ?? false;
      const percent = score?.percent ?? 50;
      return {
        id: spec.trait,
        kind: "trait",
        label,
        value: seen ? `${percent}%` : UNSEEN_VALUE,
        sentence: seen
          ? copy("stat.trait.sentence", { label, percent })
          : copy("stat.trait.unseen.sentence", { label }),
        fill: seen && score ? score.score : 0,
        seen,
        preview: null,
        dimmed: false,
        delta: null,
        pulseKey: 0,
      };
    }
    const value = {
      points: counters.points,
      streak: counters.streak,
      "best-streak": counters.bestStreak,
      remaining: Math.max(0, progress.total - progress.answered),
      answered: progress.answered,
    }[spec.kind];
    const [labelKey, sentenceKey] = COUNTER_COPY[spec.kind];
    return {
      id: spec.kind,
      kind: spec.kind,
      label: copy(labelKey),
      value: String(value),
      sentence: copy(sentenceKey, { value }),
      fill: null,
      seen: true,
      preview: null,
      dimmed: false,
      delta: null,
      pulseKey: 0,
    };
  });
}

function meterView(id: string, { meters, copy }: StatsInput): StatView {
  const def = meters?.config.items.find((m) => m.id === id);
  const min = def?.min ?? 0;
  const max = def?.max ?? 100;
  const label = def?.label ?? id;
  const value = Math.min(max, Math.max(min, meters?.values[id] ?? def?.start ?? min));
  const side = meters?.config.endWhen !== undefined && Object.hasOwn(meters.config.endWhen.at, id) ? meters.config.endWhen.at[id] : undefined;
  const risk = side === undefined ? "" : ` ${copy(`stat.meter.risk.${side}`, { min, max })}`;
  return {
    id,
    kind: "meter",
    label,
    value: String(value),
    sentence: `${copy("stat.meter.sentence", { label, value, min, max })}${risk}`,
    fill: max > min ? (value - min) / (max - min) : 0,
    seen: true,
    preview: null,
    dimmed: false,
    delta: null,
    pulseKey: 0,
    loss: side,
    icon: def?.icon,
  };
}

export type StatDecoration = {
  /** Preview marks by trait id (see `views/preview.ts`). */
  preview?: ReadonlyMap<string, { direction: "up" | "down"; strength: 1 | 2 | 3 }> | undefined;
  /** Swipe deltas by trait id; `key` changes per answer. */
  deltas?: ReadonlyMap<string, { value: number; key: number; tone?: "good" | "bad" | "muted" | undefined }> | undefined;
  /** Pulse counters by stat id, owned by the session. */
  pulseKeys?: Readonly<Record<string, number>> | undefined;
};

export function decorateStats(stats: readonly StatView[], d: StatDecoration): StatView[] {
  const active = d.preview !== undefined && d.preview.size > 0;
  return stats.map((s) => {
    const mark = d.preview?.get(s.id) ?? null;
    return {
      ...s,
      preview: s.kind === "trait" ? mark : null,
      dimmed: active && (s.kind !== "trait" || mark === null),
      delta: s.kind === "trait" || s.kind === "meter" ? (d.deltas?.get(s.id) ?? null) : null,
      pulseKey: d.pulseKeys?.[s.id] ?? s.pulseKey,
    };
  });
}
