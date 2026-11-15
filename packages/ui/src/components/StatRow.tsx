"use client";
import { useEffect, useState, type ComponentType } from "react";
import { DELTA_HOLD_MS, deltaTone, formatDelta } from "../views/deltas";
import type { StatView } from "../views/stats";
import { Icon } from "./Icon";

export type StatIconProps = { stat: StatView };
export type StatRowProps = {
  stats: readonly StatView[];
  /** Accessible name of the list, from the `stats.label` copy. */
  label: string;
  icon?: ComponentType<StatIconProps> | undefined;
  reducedMotion: boolean;
};

/** Neutral icon: a gauge for traits, a dot for counters, so every column still has an icon. */
function DefaultStatIcon({ stat }: StatIconProps) {
  if (stat.fill === null) return <span className="sk-dot" />;
  if (stat.kind === "meter") return <MeterGauge stat={stat} />;
  return (
    <span className="sk-gauge">
      <span className="sk-gauge-fill" style={{ height: `${Math.round(stat.fill * 100)}%` }} />
    </span>
  );
}

/** A bar: vertical gauge, with a tick past the end (or both ends) where the run ends. The tick is a shape; the sentence says it too. */
function MeterGauge({ stat }: { stat: StatView }) {
  const fill = stat.fill ?? 0;
  return (
    <span className="sk-mgauge">
      <span className="sk-mgauge-track">
        <span className="sk-mgauge-fill" style={{ height: `${Math.round(fill * 100)}%` }} />
      </span>
      {stat.loss === "min" || stat.loss === "both" ? <span className="sk-gauge-tick sk-gauge-tick--min" /> : null}
      {stat.loss === "max" || stat.loss === "both" ? <span className="sk-gauge-tick sk-gauge-tick--max" /> : null}
    </span>
  );
}

function Arrows({ mark }: { mark: NonNullable<StatView["preview"]> }) {
  const count = mark.strength === 3 ? 2 : 1;
  const size = mark.strength === 1 ? "sk-arrow--s" : "sk-arrow--m";
  return (
    <span className="sk-pre">
      {Array.from({ length: count }, (_, i) => (
        <Icon key={i} name={mark.direction} className={`sk-arrow ${size}`} />
      ))}
    </span>
  );
}

/** Shows "+12" / "\u22126" / "0". Under reduced motion it does not fade; it is removed after the hold time. */
function Delta({ delta, reducedMotion }: { delta: NonNullable<StatView["delta"]>; reducedMotion: boolean }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!reducedMotion) return;
    const id = setTimeout(() => setGone(true), DELTA_HOLD_MS);
    return () => clearTimeout(id);
  }, [reducedMotion]);
  if (gone) return null;
  return <span className={`sk-delta sk-delta--${delta.tone ?? deltaTone(delta.value)}`}>{formatDelta(delta.value)}</span>;
}

/** From this many bars on the row becomes a horizontal strip instead of sharing the width (Req 9.2). */
export const STRIP_FROM = 7;

/**
 * The stat row. Every stat shows icon, value and label at all times. Assistive technology gets one
 * sentence per stat; the visible parts are hidden from it so nothing is read twice (Req 11).
 */
export function StatRow({ stats, label, icon: Slot, reducedMotion }: StatRowProps) {
  const previewing = stats.some((s) => s.preview !== null);
  const meters = stats.length > 0 && stats.every((s) => s.kind === "meter");
  const strip = meters && stats.length >= STRIP_FROM;
  return (
    <ul
      className={previewing ? "sk-stats has-pre" : "sk-stats"}
      aria-label={label}
      data-reduced={reducedMotion ? "true" : undefined}
      data-many={stats.length > 4 ? "true" : undefined}
      data-meters={meters ? "true" : undefined}
      data-strip={strip ? "true" : undefined}
    >
      {stats.map((s) => {
        const cls = ["sk-stat"];
        if (s.preview) cls.push("is-pre", s.preview.direction === "up" ? "is-up" : "is-down");
        if (s.dimmed) cls.push("is-dim");
        return (
          <li
            key={s.id}
            className={cls.join(" ")}
            tabIndex={0}
            data-stat={s.id}
            onFocus={strip ? (e) => e.currentTarget.scrollIntoView?.({ block: "nearest", inline: "nearest" }) : undefined}
          >
            <span className="sk-sr-only">{s.sentence}</span>
            <span className="sk-stat-visual" aria-hidden="true">
              {s.preview ? <Arrows mark={s.preview} /> : null}
              {s.delta ? <Delta key={s.delta.key} delta={s.delta} reducedMotion={reducedMotion} /> : null}
              <span key={`pulse-${s.pulseKey}`} className={s.pulseKey > 0 && !reducedMotion ? "sk-ico is-pulse" : "sk-ico"}>
                {Slot ? <Slot stat={s} /> : <DefaultStatIcon stat={s} />}
              </span>
              <span className="sk-val">{s.value}</span>
              <span className="sk-lab" title={s.kind === "meter" ? s.label : undefined}>
                {s.label}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
