import { evaluateRule } from "@swiperkit/core";
import type { Rule } from "@swiperkit/schema";
import type { DropReason, WarningCode } from "../errors.js";
import type { MalformedLine, SourceRecord } from "../records.js";
import type { MapOutcome } from "./map.js";

/** Samples kept per drop reason (Req 9.6). */
export const SAMPLES_PER_REASON = 5;

export type Sample = { index: number; line?: number; sourceId?: string; path?: string };

/** `read = filteredOut + dropped + candidates` (Req 10.4). */
export type Counts = { read: number; filteredOut: number; dropped: number; candidates: number };

export type Candidate<T> = { index: number; line?: number; item: T };

export type CollectorResult<T> = {
  /** Mapped items in record order. */
  candidates: Candidate<T>[];
  counts: Counts;
  /** Drop counts by reason; only reasons that occurred. */
  drops: Partial<Record<DropReason, number>>;
  /** The first {@link SAMPLES_PER_REASON} drops per reason. */
  samples: Partial<Record<DropReason, Sample[]>>;
  /** Warning counts by code; only codes that occurred. */
  warnings: Partial<Record<WarningCode, number>>;
};

export type Collector<T> = {
  /** Feeds one record or malformed line, in file order. Never throws. */
  push(item: SourceRecord | MalformedLine): void;
  finish(): CollectorResult<T>;
};

export type CollectorOptions<T> = {
  /** `select.filter`, evaluated over the RAW record before mapping (Req 10.1-10.3). */
  filter?: Rule | undefined;
  /** Maps a raw object record to an item or a drop reason. */
  map: (record: Record<string, unknown>) => MapOutcome<T>;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Single-pass collector for stage 1 and the filter of stage 2. Each record has exactly one
 * outcome: dropped `not-an-object` / `malformed-line`, filtered out, dropped by the mapper, or a
 * candidate (Req 9.5, 10.4). Holds candidates and counters only, never the raw records.
 */
export function createCollector<T>(options: CollectorOptions<T>): Collector<T> {
  const candidates: Candidate<T>[] = [];
  const counts: Counts = { read: 0, filteredOut: 0, dropped: 0, candidates: 0 };
  const drops: Partial<Record<DropReason, number>> = {};
  const samples: Partial<Record<DropReason, Sample[]>> = {};
  const warnings: Partial<Record<WarningCode, number>> = {};

  function dropRecord(reason: DropReason, sample: Sample): void {
    counts.dropped += 1;
    drops[reason] = (drops[reason] ?? 0) + 1;
    const kept = (samples[reason] ??= []);
    if (kept.length < SAMPLES_PER_REASON) kept.push(sample);
  }

  return {
    push(item) {
      counts.read += 1;
      if ("malformed" in item) {
        dropRecord("malformed-line", { index: item.malformed.index, line: item.malformed.line });
        return;
      }
      const where = { index: item.index, ...(item.line === undefined ? {} : { line: item.line }) };
      const value = item.value;
      if (!isPlainObject(value)) {
        dropRecord("not-an-object", where);
        return;
      }
      if (options.filter !== undefined && !evaluateRule(options.filter, value)) {
        counts.filteredOut += 1;
        return;
      }
      const outcome = options.map(value);
      if (!outcome.ok) {
        dropRecord(outcome.reason, {
          ...where,
          ...(outcome.sourceId === undefined ? {} : { sourceId: outcome.sourceId }),
          ...(outcome.path === undefined ? {} : { path: outcome.path }),
        });
        return;
      }
      counts.candidates += 1;
      for (const code of outcome.warnings) warnings[code] = (warnings[code] ?? 0) + 1;
      candidates.push({ ...where, item: outcome.item });
    },
    finish() {
      return { candidates, counts, drops, samples, warnings };
    },
  };
}
