// A typed stub of the swiper-core persistence functions and the engine factory, as one `CorePort`.
// Same semantics as swiper-core design "persist.ts": failures are values, never exceptions, and the
// store may throw (a full or blocked localStorage) without breaking the game.
import type { CorePort } from "../src/session/core-port";
import type { Engine, EngineError, KeyValueStore, Result, SessionState } from "../src/contract-stub";
import { createStubEngine } from "./stub-engine";

export const sessionKey = (appId: string, deckId: string): string => `swiperkit:v1:${appId}:${deckId}`;
const completedKey = (appId: string, deckId: string): string => `swiperkit:v1:${appId}:${deckId}:completed`;

const unavailable = (message: string): { ok: false; error: EngineError } => ({
  ok: false,
  error: { code: "storage-unavailable", message },
});

export function createMemoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

export const stubCorePort: CorePort = {
  createEngine: (input) => createStubEngine(input),
  createMemoryStore,
  createWebStore: (storage) => ({
    get: (k) => storage.getItem(k),
    set: (k, v) => storage.setItem(k, v),
    remove: (k) => storage.removeItem(k),
  }),

  saveSession(store, engine, state): Result<void> {
    try {
      store.set(sessionKey(engine.config.app.id, engine.deck.id), engine.serialize(state));
      return { ok: true, value: undefined };
    } catch {
      return unavailable("could not save");
    }
  },

  loadSession(store, engine): Result<SessionState | null> {
    let raw: string | null;
    try {
      raw = store.get(sessionKey(engine.config.app.id, engine.deck.id));
    } catch {
      return unavailable("could not read");
    }
    if (raw === null) return { ok: true, value: null };
    const restored = engine.restore(raw);
    if (restored.ok) return restored;
    try {
      store.remove(sessionKey(engine.config.app.id, engine.deck.id));
    } catch {
      // nothing to do: the snapshot is discarded either way
    }
    return { ok: true, value: null };
  },

  clearSession(store, engine): Result<void> {
    try {
      store.remove(sessionKey(engine.config.app.id, engine.deck.id));
      return { ok: true, value: undefined };
    } catch {
      return unavailable("could not clear");
    }
  },

  recordCompleted(store, engine: Engine, state, at): Result<void> {
    try {
      const key = completedKey(engine.config.app.id, engine.deck.id);
      const list = JSON.parse(store.get(key) ?? "[]") as unknown[];
      list.push({ at, seed: state.seed, answered: state.answers.length, total: engine.progress(state).total });
      store.set(key, JSON.stringify(list));
      return { ok: true, value: undefined };
    } catch {
      return unavailable("could not record");
    }
  },
};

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
