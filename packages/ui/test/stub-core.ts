// Test doubles for the cases the real `@swiperkit/core` cannot produce on demand: a store that
// throws (a full or blocked localStorage) and a memory store whose contents a test can read.
// Everything else in the session tests runs against the real core.
import type { KeyValueStore } from "../src/contract-stub";

export function createMemoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

/** A store whose every call throws, for the "storage failure never stops the game" tests. */
export const throwingStore: KeyValueStore = {
  get: () => {
    throw new Error("blocked");
  },
  set: () => {
    throw new Error("quota");
  },
  remove: () => {
    throw new Error("blocked");
  },
};
