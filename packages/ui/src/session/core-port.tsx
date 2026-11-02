"use client";
import { createContext, useContext } from "react";
import type {
  Engine,
  EngineError,
  EngineInput,
  KeyValueStore,
  Result,
  SessionState,
  StorageLike,
} from "../contract-stub";

/**
 * The core runtime the session needs: the engine factory and the persistence functions
 * (swiper-core design "Public API" and "persist.ts"). It is one object behind a context so the
 * swap to the real `@swiperkit/core` (task 4.9) is one default value, and a test can hand in a
 * stub or a store that fails.
 */
export interface CorePort {
  createEngine(input: EngineInput): Result<Engine, EngineError[]>;
  createMemoryStore(): KeyValueStore;
  createWebStore(storage: StorageLike): KeyValueStore;
  saveSession(store: KeyValueStore, engine: Engine, state: SessionState): Result<void>;
  loadSession(store: KeyValueStore, engine: Engine): Result<SessionState | null>;
  clearSession(store: KeyValueStore, engine: Engine): Result<void>;
  recordCompleted(store: KeyValueStore, engine: Engine, state: SessionState, at: number): Result<void>;
}

const notWired: EngineError = {
  code: "invalid-event",
  message: "@swiperkit/core is not wired into @swiperkit/ui yet (swiper-ui task 4.9).",
};

const memory: KeyValueStore = { get: () => null, set: () => undefined, remove: () => undefined };

/** Default until task 4.9: every engine start fails, so the player sees the error screen. */
export const unwiredCorePort: CorePort = {
  createEngine: () => ({ ok: false, error: [notWired] }),
  createMemoryStore: () => memory,
  createWebStore: () => memory,
  saveSession: () => ({ ok: true, value: undefined }),
  loadSession: () => ({ ok: true, value: null }),
  clearSession: () => ({ ok: true, value: undefined }),
  recordCompleted: () => ({ ok: true, value: undefined }),
};

/** Internal (not exported from the package). */
export const CorePortContext = createContext<CorePort>(unwiredCorePort);
export const useCorePort = (): CorePort => useContext(CorePortContext);
