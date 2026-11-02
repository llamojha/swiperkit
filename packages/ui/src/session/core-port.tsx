"use client";
import { createContext, useContext } from "react";
import {
  clearSession,
  createEngine,
  createMemoryStore,
  createWebStore,
  loadSession,
  recordCompleted,
  saveSession,
  type Engine,
  type EngineError,
  type EngineInput,
  type KeyValueStore,
  type Result,
  type SessionState,
  type StorageLike,
} from "../contract-stub";

/**
 * The core runtime the session needs: the engine factory and the persistence functions
 * (swiper-core design "Public API" and "persist.ts"). It is one object behind a context so the
 * default is the real `@swiperkit/core` and a test can hand in a
 * stub or a store that fails.
 */
export interface CorePort {
  createEngine(input: EngineInput): Result<Engine, EngineError[]>;
  createMemoryStore(): KeyValueStore;
  createWebStore(storage: StorageLike): KeyValueStore;
  saveSession(store: KeyValueStore, engine: Engine, state: SessionState): Result<void>;
  loadSession(store: KeyValueStore, engine: Engine, onDiagnostic?: (d: EngineError) => void): Result<SessionState | null>;
  clearSession(store: KeyValueStore, engine: Engine): Result<void>;
  recordCompleted(store: KeyValueStore, engine: Engine, state: SessionState, at: number): Result<void>;
}

/** The real `@swiperkit/core`. Tests hand in a different port to force a failing store or engine. */
export const realCorePort: CorePort = {
  createEngine,
  createMemoryStore,
  createWebStore,
  saveSession,
  loadSession,
  clearSession,
  recordCompleted,
};

/** Internal (not exported from the package). */
export const CorePortContext = createContext<CorePort>(realCorePort);
export const useCorePort = (): CorePort => useContext(CorePortContext);
