import { stringifyDeck } from "@swiperkit/schema";
import type { Deck, SessionState } from "@swiperkit/schema";
import type { Engine } from "./engine.js";
import { err, ok } from "./result.js";
import type { EngineError, Result } from "./result.js";
import type { SessionResult } from "./results.js";

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** FNV-1a, 32 bits, over the UTF-8 bytes of `text`; 8 lowercase hex digits. */
export function fnv1a32(text: string): string {
  let hash = FNV_OFFSET;
  for (const byte of new TextEncoder().encode(text)) {
    hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** Identifies a deck build: FNV-1a 32 of `stringifyDeck(deck)` (Req 12.5). */
export function deckFingerprint(deck: Deck): string {
  return fnv1a32(stringifyDeck(deck));
}

/** Synchronous string storage. Implementations may throw; the functions below catch (Req 13.3). */
export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** The part of `Storage` that core needs; the app passes `window.localStorage` (Req 13.1). */
export type StorageLike = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
};

export type CompletedSummary = {
  at: number;
  seed: number;
  answered: number;
  total: number;
  result: SessionResult;
};

/** Most recent completed sessions kept per app and deck (Req 13.5). */
const COMPLETED_LIMIT = 20;

export function createMemoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    get: (key) => data.get(key) ?? null,
    set: (key, value) => {
      data.set(key, value);
    },
    remove: (key) => {
      data.delete(key);
    },
  };
}

export function createWebStore(storage: StorageLike): KeyValueStore {
  return {
    get: (key) => storage.getItem(key),
    set: (key, value) => {
      storage.setItem(key, value);
    },
    remove: (key) => {
      storage.removeItem(key);
    },
  };
}

export function sessionKey(appId: string, deckId: string): string {
  return `swiperkit:v1:${appId}:${deckId}`;
}

const keyFor = (engine: Engine): string => sessionKey(engine.config.app.id, engine.deck.id);
const completedKey = (engine: Engine): string => `${keyFor(engine)}:completed`;

const unavailable = (cause: unknown): { ok: false; error: EngineError } =>
  err({
    code: "storage-unavailable",
    message: `The storage could not be used: ${cause instanceof Error ? cause.message : String(cause)}`,
  });

/** Writes the serialized state. A throwing store gives `storage-unavailable` (Req 13.2, 13.3). */
export function saveSession(store: KeyValueStore, engine: Engine, state: SessionState): Result<void> {
  try {
    store.set(keyFor(engine), engine.serialize(state));
    return ok(undefined);
  } catch (cause) {
    return unavailable(cause);
  }
}

/**
 * `ok(null)` when nothing is stored. A stale or invalid snapshot is removed, reported through
 * `onDiagnostic` and also gives `ok(null)` (Req 13.4).
 */
export function loadSession(
  store: KeyValueStore,
  engine: Engine,
  onDiagnostic?: (d: EngineError) => void,
): Result<SessionState | null> {
  const key = keyFor(engine);
  let raw: string | null;
  try {
    raw = store.get(key);
  } catch (cause) {
    return unavailable(cause);
  }
  if (raw === null) return ok(null);
  const restored = engine.restore(raw);
  if (restored.ok) return ok(restored.value);
  try {
    store.remove(key);
  } catch (cause) {
    return unavailable(cause);
  }
  onDiagnostic?.(restored.error);
  return ok(null);
}

export function clearSession(store: KeyValueStore, engine: Engine): Result<void> {
  try {
    store.remove(keyFor(engine));
    return ok(undefined);
  } catch (cause) {
    return unavailable(cause);
  }
}

const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function isSummary(v: unknown): v is CompletedSummary {
  if (typeof v !== "object" || v === null) return false;
  const e = v as Record<string, unknown>;
  return (
    isFiniteNumber(e.at) &&
    isFiniteNumber(e.seed) &&
    isFiniteNumber(e.answered) &&
    isFiniteNumber(e.total) &&
    typeof e.result === "object" &&
    e.result !== null
  );
}

/** Completed sessions, oldest first; malformed entries are dropped, a bad list reads as empty. */
export function listCompleted(store: KeyValueStore, engine: Engine): CompletedSummary[] {
  try {
    const raw = store.get(completedKey(engine));
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isSummary) : [];
  } catch {
    return [];
  }
}

/** Appends a finished session to the list, keeping the 20 most recent; `at` comes from the caller. */
export function recordCompleted(
  store: KeyValueStore,
  engine: Engine,
  state: SessionState,
  at: number,
): Result<void> {
  const result = engine.getResult(state);
  if (result === null) {
    return err({ code: "wrong-phase", message: "Only a complete session can be recorded." });
  }
  const entry: CompletedSummary = {
    at,
    seed: state.seed,
    answered: result.answered,
    total: result.total,
    result,
  };
  try {
    const next = [...listCompleted(store, engine), entry].slice(-COMPLETED_LIMIT);
    store.set(completedKey(engine), JSON.stringify(next));
    return ok(undefined);
  } catch (cause) {
    return unavailable(cause);
  }
}
