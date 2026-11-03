import { createRng, resolvePath, shuffle } from "@swiperkit/core";
import type { Candidate } from "./collect.js";

/** Balance group as shown in the build report: keys sorted by code point (Req 14.3). */
export type BalanceGroup = { key: string; available: number; selected: number };

export type SelectOptions = {
  /** `"expected"` (read from `item.expected`), a field path on the mapped item, or absent. */
  balanceBy?: string | undefined;
  size: number;
  seed: number;
};

export type Selection<T> = {
  /** Selected candidates in record order (Req 14.6). */
  selected: Candidate<T>[];
  /** Present only when `balanceBy` is set. */
  groups?: BalanceGroup[];
};

/** Orders strings by Unicode code point, not by UTF-16 code unit (Req 14.3). */
function compareCodePoints(a: string, b: string): number {
  const left = Array.from(a, (c) => c.codePointAt(0) ?? 0);
  const right = Array.from(b, (c) => c.codePointAt(0) ?? 0);
  const length = Math.min(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const diff = (left[i] as number) - (right[i] as number);
    if (diff !== 0) return diff;
  }
  return left.length - right.length;
}

/**
 * The group key of one mapped item (Req 14.2): string form of the value, the first element of an
 * array, `""` when missing or not a string / finite number.
 */
function groupKey(item: unknown, balanceBy: string): string {
  const raw = resolvePath(item, balanceBy);
  const value = Array.isArray(raw) ? (raw[0] as unknown) : raw;
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function byRecordOrder<T>(a: Candidate<T>, b: Candidate<T>): number {
  return a.index - b.index;
}

/**
 * Seeded sampling (design "Sampling"). Pure and deterministic: one `createRng(seed)`, consumed in
 * key-sorted group order. Fewer candidates than `size` select all of them.
 */
export function selectCandidates<T>(candidates: readonly Candidate<T>[], options: SelectOptions): Selection<T> {
  const { size, seed, balanceBy } = options;
  const rng = createRng(seed);

  if (balanceBy === undefined) {
    const picked = candidates.length <= size ? candidates.slice() : shuffle(candidates, rng).slice(0, size);
    return { selected: picked.sort(byRecordOrder) };
  }

  const grouped = new Map<string, Candidate<T>[]>();
  for (const candidate of candidates) {
    const key = groupKey(candidate.item, balanceBy);
    const list = grouped.get(key);
    if (list === undefined) grouped.set(key, [candidate]);
    else list.push(candidate);
  }
  const keys = [...grouped.keys()].sort(compareCodePoints);
  const orders = keys.map((key) => shuffle(grouped.get(key) as Candidate<T>[], rng));

  const picked: Candidate<T>[] = [];
  const taken = orders.map(() => 0);
  for (let round = 0; picked.length < size; round++) {
    let any = false;
    for (let g = 0; g < orders.length && picked.length < size; g++) {
      const card = (orders[g] as Candidate<T>[])[round];
      if (card === undefined) continue;
      any = true;
      picked.push(card);
      taken[g] = (taken[g] as number) + 1;
    }
    if (!any) break;
  }

  const groups = keys.map((key, g) => ({
    key,
    available: (orders[g] as Candidate<T>[]).length,
    selected: taken[g] as number,
  }));
  return { selected: picked.sort(byRecordOrder), groups };
}
